import json
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import numpy as np
from PIL import Image

ROOT=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(ROOT/"scripts/coach"))
import photo_flow as f
import photo_refine as refine
import face_mesh_qa as meshqa
import dense_face_fit as dense

def analysis():
    p=[[.35,.35],[.65,.35],[.5,.48],[.5,.52],[.4,.62],[.6,.62],[.5,.60],[.5,.65],[.5,.8]]
    return {"usable":True,"glasses":True,"keep_hair":False,"landmarks":dict(zip(f.NAMES,p)),"warnings":[]}

class FlowTest(unittest.TestCase):
    def test_geometry_score_is_explicit_and_unmeasured_is_not_zero(self):
        def report(err):
            panel={"all":{"rmse":err},"groups":{g:{"rmse":err} for g in meshqa.GROUPS}}
            return {"status":"MEASURED","color":panel,"clay":panel}
        self.assertEqual(meshqa.geometry_score(report(.02))["score"],90)
        self.assertEqual(meshqa.geometry_score(report(0))["score"],100)
        self.assertEqual(meshqa.geometry_score(report(.25))["score"],0)
        self.assertIsNone(meshqa.geometry_score(report(float("nan")))["score"])
        self.assertIsNone(meshqa.geometry_score({})["score"])
        self.assertIsNone(meshqa.geometry_score(report(.02))["human_quality_score"])

    def test_invalid_landmarks_fail(self):
        x=analysis();x["landmarks"]["chin"]=[1.1,0]
        with self.assertRaises(ValueError):f.validate_analysis(x,(600,600))
        x=analysis();x["usable"]=False
        with self.assertRaises(ValueError):f.validate_analysis(x,(600,600))
    def test_fixed_camera_no_regression(self):
        import shutil
        with tempfile.TemporaryDirectory() as tmp:
            dest=Path(tmp)/"model.glb";shutil.copyfile(ROOT/"public/coaches/man.glb",dest)
            points=refine.model_landmarks(dest)
            target=f.project(points,[20,0,0,np.log(3000),300,300])
            result=f.guarded_fit(dest,target)
            self.assertLessEqual(result["after_normalized_rmse"],result["before_normalized_rmse"])
            self.assertFalse(result["accepted"])
    def test_flow_uses_ai_glasses_and_both_renders(self):
        with tempfile.TemporaryDirectory() as tmp:
            folder=Path(tmp);photo=folder/"source.jpg";output=folder/"model.glb";Image.new("RGB",(600,600)).save(photo)
            def build(base,ref,out,**kw):
                self.assertTrue(kw["glasses"]);out.write_bytes(b"fake");return {}
            def review(p):
                return {"status":"PASS","confirm":str(p.with_suffix(".jpg"))}
            with patch.object(f,"ai_json",side_effect=[analysis(),{"observations":[],"uncertain":[],"recommendations":[]}]),patch.object(f,"source_landmarks",side_effect=lambda photo,hint:hint),patch.object(f,"compare_aligned",return_value={"status":"MEASURED"}),patch.object(f,"generate_reference",return_value="test"),patch.object(f,"build",side_effect=build),patch.object(f,"guarded_fit",return_value={"accepted":False,"camera":[0]*6}),patch.object(f,"aligned_comparison",return_value="aligned.jpg"),patch.object(f,"GLB"),patch.object(f,"save_clay"),patch.object(f,"render_review",side_effect=review) as renders:
                r=f.run(photo,output,folder/"base.glb",max_rounds=0)
            self.assertEqual(r["technical_status"],"PASS");self.assertEqual(r["stage"],"human_review");self.assertEqual(r["identity_status"],"UNVERIFIED_REVIEW_REQUIRED");self.assertEqual(renders.call_count,2)
            with self.assertRaises(ValueError):f.run(photo,output,folder/"base.glb")
    def test_refinement_rejects_unbounded_or_unknown_edits(self):
        for bad in ({"mouth_width":2}, {"nose_depth":float("nan")},{"jaw_width":True},{"unknown":1}):
            with self.assertRaises(ValueError):refine.validate_edits(bad)
    def test_fixed_camera_candidate_preserves_source_and_selects_lower_error(self):
        src=ROOT/"public/coaches/man.glb"
        g=refine.GLB(src,require_base=False);keys=refine.landmark_ids(src)
        pts=refine.landmark_points(g,keys);cam=[20,0,0,np.log(3000),300,300]
        target=refine.project(refine.deform(pts,{"mouth_width":.7}),cam)
        with tempfile.TemporaryDirectory() as tmp:
            out=Path(tmp)/"candidate.glb"
            r=refine.candidate(src,src,keys,target,cam,{"mouth_width":.7},out)
            self.assertTrue(r["candidate_written"]);self.assertLess(r["after_rmse"],r["before_rmse"])
            made=refine.GLB(out,require_base=False);self.assertEqual(g.j["skins"],made.j["skins"])
            self.assertLessEqual(r["max_displacement_mm"],8.0)
            self.assertFalse(refine.candidate(out,src,keys,target,cam,{"mouth_width":.7},Path(tmp)/"bad.glb")["candidate_written"])
    def test_refinement_rolls_back_on_visual_rejection(self):
        with tempfile.TemporaryDirectory() as tmp:
            p=Path(tmp);model=p/"model.glb";clay=p/"clay.glb"
            report={"aligned_comparison":str(p/"aligned.jpg"),"reviews":[{"confirm":str(p/"confirm.jpg")} ]}
            proposal={"edits":{"mouth_width":.5},"reason":"test"}
            def mock_candidate(*args):return {"candidate_written":True,"after_rmse":.1,"before_rmse":.2}
            def review(path):return {"status":"PASS","confirm":str(path.with_suffix(".jpg"))}
            with patch.object(f,"landmark_ids",return_value=[]),patch.object(f,"candidate",side_effect=mock_candidate),patch.object(f,"GLB"),patch.object(f,"save_clay"),patch.object(f,"render_review",side_effect=review),patch.object(f,"aligned_comparison",return_value=str(p/"align2.jpg")),patch.object(f,"compare_aligned",return_value={"status":"MEASURED"}),patch.object(f,"improves",return_value=True),patch.object(f,"ai_json",side_effect=[proposal,{"preference":"candidate","reason":"test"},proposal,{"preference":"uncertain","reason":"test"}]):
                f.refine_rounds(p/"source.jpg",model,clay,None,None,report,3)
            self.assertEqual(report["refinement_status"],"VISUAL_REJECTED")
            self.assertTrue(report["rounds"][0]["accepted"]);self.assertFalse(report["rounds"][1]["accepted"])
            self.assertTrue(report["best_model"].endswith("-round-01.glb"))
    def test_refinement_never_advances_failed_render(self):
        with tempfile.TemporaryDirectory() as tmp:
            p=Path(tmp);model=p/"model.glb";report={"aligned_comparison":"before.jpg","reviews":[{"confirm":"before-confirm.jpg"}]}
            with patch.object(f,"landmark_ids",return_value=[]),patch.object(f,"candidate",return_value={"candidate_written":True}),patch.object(f,"GLB"),patch.object(f,"save_clay"),patch.object(f,"render_review",return_value={"status":"FAIL"}),patch.object(f,"ai_json",return_value={"edits":{"mouth_width":.5},"reason":"test"}):
                f.refine_rounds(p/"source.jpg",model,p/"clay.glb",None,None,report,3)
            self.assertEqual(report["refinement_status"],"TECHNICAL_REJECTED");self.assertEqual(report["best_model"],str(model))
    def test_face_mesh_has_original_468_and_36_oval_points(self):
        self.assertEqual(meshqa.facemesh.N,468)
        self.assertEqual(len(meshqa.facemesh.POINTS["FACE_OVAL"]),36)
        p=np.zeros((468,2));p[[263,362,386,374],0]=40
        base=meshqa.metrics(p,p)
        self.assertEqual(base["all"]["rmse"],0)
        self.assertEqual(base["groups"]["oval"]["count"],36)
        # The camera must not be re-fitted to erase the 4-pixel shift.
        shifted=meshqa.metrics(p,p+[4,0])
        self.assertAlmostEqual(shifted["all"]["rmse"],.1)
        for region in shifted["groups"].values():
            self.assertAlmostEqual(region["rmse"],.1)
        a={"status":"MEASURED","color":shifted,"clay":shifted}
        b={"status":"MEASURED","color":base,"clay":base}
        self.assertTrue(meshqa.improves(a,b))
        self.assertFalse(meshqa.improves(b,a))
        self.assertFalse(meshqa.improves(a,{"status":"UNMEASURED"}))
    def test_face_mesh_qa_reads_actual_aligned_panels_and_handles_no_face(self):
        with tempfile.TemporaryDirectory() as tmp:
            p=Path(tmp);sheet=p/"sheet.jpg";overlay=p/"overlay.jpg"
            Image.new("RGB",(600,232)).save(sheet)
            q=np.zeros((468,2));q[[263,362,386,374],0]=40
            with patch.object(meshqa,"detect",side_effect=[q,q,ValueError("No face")]):
                r=meshqa.compare_aligned(sheet,overlay)
            self.assertEqual(r["status"],"UNMEASURED")
            self.assertEqual(r["color"]["all"]["count"],468)
            self.assertTrue(overlay.exists())
    def test_refinement_never_advances_face_mesh_regression(self):
        with tempfile.TemporaryDirectory() as tmp:
            p=Path(tmp);model=p/"model.glb";report={"aligned_comparison":"before.jpg","reviews":[{"confirm":"before-confirm.jpg"}],"face_mesh":{"status":"MEASURED"}}
            with patch.object(f,"landmark_ids",return_value=[]),patch.object(f,"candidate",return_value={"candidate_written":True}),patch.object(f,"GLB"),patch.object(f,"save_clay"),patch.object(f,"render_review",return_value={"status":"PASS","confirm":"candidate.jpg"}),patch.object(f,"aligned_comparison",return_value="candidate-aligned.jpg"),patch.object(f,"compare_aligned",return_value={"status":"UNMEASURED"}),patch.object(f,"ai_json",return_value={"edits":{"mouth_width":.5},"reason":"test"}) as ai:
                f.refine_rounds(p/"source.jpg",model,p/"clay.glb",None,None,report,3)
            self.assertEqual(report["refinement_status"],"FACE_MESH_REJECTED")
            self.assertEqual(report["best_model"],str(model))
            self.assertEqual(ai.call_count,1)
    def test_dense_field_has_bounded_screen_plane_motion(self):
        rng=np.random.default_rng(44)
        q=rng.uniform([100,100],[300,300],(468,2))
        q[[33,133,159,145]]=[140,180];q[[263,362,386,374]]=[240,180]
        fn=dense.field([q+[5,0],q,q])
        self.assertGreater(float(fn(q[[1]])[0,0]),0)
        cfg={"quaternion":[0,0,0,1],"position":[0,1.7,2],"scale":1000,"width":400,"height":400}
        vertices=np.array([[0,1.7,.14],[0,1.0,.14],[0,1.7,-.1]])
        out=dense.displace(vertices,cfg,lambda xy:np.full_like(xy,1000.),1.)
        self.assertLessEqual(np.linalg.norm(out[0]-vertices[0]),.008001)
        np.testing.assert_allclose(out[1:],vertices[1:],atol=1e-7)
        np.testing.assert_allclose(out[:,2],vertices[:,2],atol=1e-7)
    def test_dense_loop_does_not_promote_unmeasured_model(self):
        with tempfile.TemporaryDirectory() as tmp:
            p=Path(tmp);model=p/"model.glb";clay=p/"model-clay.glb"
            report={"aligned_comparison":"base.jpg","reviews":[{"confirm":"base-confirm.jpg"}],"face_mesh":{"status":"MEASURED"}}
            with patch.object(f,"alignment_geometry",return_value=(None,{})),patch.object(f,"safe_candidate",return_value={"candidate_written":True}),patch.object(f,"GLB"),patch.object(f,"save_clay"),patch.object(f,"aligned_comparison",return_value="aligned.jpg"),patch.object(f,"compare_aligned",return_value={"status":"UNMEASURED"}),patch.object(f,"render_review") as reviews:
                f.dense_rounds(p/"photo.jpg",model,clay,None,None,report,1)
            self.assertEqual(report["dense_status"],"NO_SAFE_IMPROVEMENT")
            self.assertEqual(report["best_model"],str(model));reviews.assert_not_called()
    def test_dense_loop_preserves_best_on_visual_veto(self):
        with tempfile.TemporaryDirectory() as tmp:
            p=Path(tmp);model=p/"base.glb";clay=p/"base-clay.glb"
            report={"aligned_comparison":"base.jpg","reviews":[{"confirm":"base-confirm.jpg"}],"face_mesh":{"status":"MEASURED"}}
            candidate_report={"status":"MEASURED"}
            with patch.object(f,"alignment_geometry",return_value=(None,{})),patch.object(f,"safe_candidate",return_value={"candidate_written":True}),patch.object(f,"GLB"),patch.object(f,"save_clay"),patch.object(f,"aligned_comparison",return_value="aligned.jpg"),patch.object(f,"compare_aligned",return_value=candidate_report),patch.object(f,"admissible",return_value=True),patch.object(f,"objective",return_value=.03),patch.object(f,"render_review",return_value={"status":"PASS","confirm":"candidate.jpg"}),patch.object(f,"ai_json",return_value={"preference":"uncertain","reason":"not natural"}):
                f.dense_rounds(p/"photo.jpg",model,clay,None,None,report,1)
            self.assertEqual(report["best_model"],str(model))
            self.assertTrue(all(row["reason"]=="Visual improvement not established" for row in report["dense_rounds"]))
    def test_dense_loop_selects_real_render_review_best_pointer(self):
        with tempfile.TemporaryDirectory() as tmp:
            p=Path(tmp);model=p/"base.glb";clay=p/"base-clay.glb"
            report={"aligned_comparison":"base.jpg","reviews":[{"confirm":"base-confirm.jpg"}],"face_mesh":{"status":"MEASURED"}}
            with patch.object(f,"alignment_geometry",return_value=(None,{})),patch.object(f,"safe_candidate",return_value={"candidate_written":True}),patch.object(f,"GLB"),patch.object(f,"save_clay"),patch.object(f,"aligned_comparison",return_value="aligned.jpg"),patch.object(f,"compare_aligned",return_value={"status":"MEASURED"}),patch.object(f,"admissible",return_value=True),patch.object(f,"objective",side_effect=[.04,.03,.05]),patch.object(f,"render_review",return_value={"status":"PASS","confirm":"candidate.jpg"}),patch.object(f,"ai_json",return_value={"preference":"candidate","reason":"test"}):
                f.dense_rounds(p/"photo.jpg",model,clay,None,None,report,1)
            self.assertTrue(report["best_model"].endswith("-dense-01-2.glb"))
            self.assertEqual(sum(row["accepted"] for row in report["dense_rounds"]),1)
    def test_appearance_rollback_when_geometry_regresses(self):
        with tempfile.TemporaryDirectory() as tmp:
            p=Path(tmp);model=p/"model.glb"
            report={"best_model":str(model),"best_aligned":str(p/"aligned.jpg"),
                    "best_confirm":str(p/"confirm.jpg"),"best_face_mesh":{"status":"MEASURED"}}
            before={"error_ab":10.,"error_l":2.,"error_inner_l75":12.}
            after={"error_ab":2.,"error_l":1.,"error_inner_l75":5.}
            with patch.object(f,"alignment_geometry",return_value=(None,{})),patch.object(f.appearance,"measure",side_effect=[before,after,after]),patch.object(f.appearance,"eye_measure",side_effect=ValueError("unmeasured")),patch.object(f.appearance,"candidate",return_value={}),patch.object(f,"GLB"),patch.object(f,"save_clay"),patch.object(f,"aligned_comparison",return_value=p/"candidate.jpg"),patch.object(f,"compare_aligned",return_value={"status":"MEASURED"}),patch.object(f,"non_regression",return_value=False),patch.object(f,"render_review") as review:
                f.appearance_rounds(p/"photo.jpg",model,None,None,report,1)
            self.assertEqual(report["best_model"],str(model))
            self.assertEqual(report["appearance_status"],"NO_SAFE_IMPROVEMENT")
            self.assertEqual(report["appearance_rounds"][0]["reason"],"Face geometry regression")
            review.assert_not_called()
    def test_appearance_accepts_only_after_pose_and_visual_gates(self):
        with tempfile.TemporaryDirectory() as tmp:
            p=Path(tmp);model=p/"model.glb"
            report={"best_model":str(model),"best_aligned":str(p/"aligned.jpg"),
                    "best_confirm":str(p/"confirm.jpg"),"best_face_mesh":{"status":"MEASURED"}}
            before={"error_ab":10.,"error_l":2.,"error_inner_l75":12.}
            after={"error_ab":2.,"error_l":1.,"error_inner_l75":5.}
            with patch.object(f,"alignment_geometry",return_value=(None,{})),patch.object(f.appearance,"measure",side_effect=[before,after,after]),patch.object(f.appearance,"eye_measure",side_effect=ValueError("unmeasured")),patch.object(f.appearance,"candidate",return_value={}),patch.object(f,"GLB"),patch.object(f,"save_clay"),patch.object(f,"aligned_comparison",return_value=p/"candidate.jpg"),patch.object(f,"compare_aligned",return_value={"status":"MEASURED"}),patch.object(f,"non_regression",return_value=True),patch.object(f,"render_review",return_value={"status":"PASS","confirm":str(p/"new.jpg")}) as review,patch.object(f,"ai_json",side_effect=[{"preference":"previous","reason":"veto"},{"preference":"candidate","reason":"test"}]):
                f.appearance_rounds(p/"photo.jpg",model,None,None,report,1)
            self.assertTrue(report["best_model"].endswith("-appearance-mouth-2.glb"))
            self.assertEqual(report["appearance_status"],"COMPLETED")
            self.assertEqual(review.call_count,4)
    def test_glasses_adjustment_is_accessory_only_and_bounded(self):
        import glasses_fit as gf
        from photo_coach import GLB,add_glasses
        g=GLB(ROOT/"public/coaches/man.glb",require_base=False)
        add_glasses(g);p,v=gf.frame(g)
        old=v.copy()
        np.testing.assert_allclose(gf.transform(v,gf.IDENTITY),v,atol=1e-8)
        new=gf.transform(v,[.87,.93,.0007,-.0019,.025])
        np.testing.assert_array_equal(v,old)
        np.testing.assert_allclose(new[544:552],old[544:552])
        np.testing.assert_allclose(new[1096:1104],old[1096:1104])
        self.assertGreater(np.max(np.abs(new-old)),.001)
        with self.assertRaises(ValueError):gf.transform(v,[.5,1,0,0,0])
        with self.assertRaises(ValueError):gf.transform(v,[float("nan"),1,0,0,0])
    def test_glasses_stage_rejects_face_regression_then_accepts(self):
        with tempfile.TemporaryDirectory() as tmp:
            p=Path(tmp);model=p/"model.glb"
            report={"analysis":{"glasses":True},"best_model":str(model),"best_aligned":str(p/"aligned.jpg"),"best_confirm":str(p/"confirm.jpg"),"best_face_mesh":{"status":"MEASURED"}}
            with patch.object(f,"alignment_geometry",return_value=(None,{})),patch.object(f.glasses_fit,"fit",return_value=None),patch.object(f.glasses_fit,"visibility",return_value={"per_lens":[.2,.2]}),patch.object(f.glasses_fit,"candidate",return_value={"candidate_written":True}),patch.object(f,"GLB"),patch.object(f,"save_clay"),patch.object(f,"aligned_comparison",return_value=p/"candidate.jpg"),patch.object(f,"compare_aligned",return_value={"status":"MEASURED"}),patch.object(f,"non_regression",side_effect=[False,True]),patch.object(f,"render_review",return_value={"status":"PASS","confirm":str(p/"new.jpg")}) as review,patch.object(f,"ai_json",return_value={"preference":"candidate","reason":"test"}):
                f.glasses_rounds(p/"photo.jpg",model,None,None,report,1)
            self.assertEqual(report["glasses_status"],"COMPLETED")
            self.assertTrue(report["best_model"].endswith("-glasses-2.glb"))
            self.assertEqual(report["glasses_rounds"][0]["reason"],"Face landmark regression")
            self.assertEqual(review.call_count,2)
    def test_local_face_field_preserves_distant_points(self):
        import local_face_fit as lf
        rng=np.random.default_rng(21);q=rng.uniform(100,600,(468,2))
        q[33]=[200,250];q[133]=[250,250];q[159]=[225,240];q[145]=[225,260]
        q[263]=[400,250];q[362]=[350,250];q[386]=[375,240];q[374]=[375,260]
        a=q.copy();a[lf.indices(q,"eyes"),1]+=3
        fun=lf.field(np.array([a,q,q]),"eyes",.15,.09)
        np.testing.assert_allclose(fun([[5000,5000]]),0,atol=1e-9)
        self.assertGreater(np.max(np.abs(fun(q[lf.indices(q,"eyes")]))),.01)
        with self.assertRaises(ValueError):lf.field(np.zeros((3,467,2)),"eyes")
    def test_stock_hair_seam_only_changes_texture_and_keeps_alpha(self):
        import hair_seam
        from photo_coach import GLB
        src=ROOT/"public/coaches/man.glb"
        with tempfile.TemporaryDirectory() as tmp:
            dst=Path(tmp)/"hair.glb";r=hair_seam.candidate(src,dst)
            self.assertTrue(r["candidate_written"]);self.assertTrue(r["alpha_unchanged"])
            self.assertLess(r["after"],r["before"])
            a,b=GLB(src,require_base=False),GLB(dst,require_base=False)
            self.assertEqual(a.j["skins"],b.j["skins"])
            for n in range(len(a.j["accessors"])):np.testing.assert_array_equal(a.read_acc(n),b.read_acc(n))
    def test_regional_stage_rollback_on_global_regression(self):
        with tempfile.TemporaryDirectory() as tmp:
            p=Path(tmp);report={"best_model":str(p/"model.glb"),"best_aligned":str(p/"aligned.jpg"),"best_confirm":str(p/"confirm.jpg"),"best_face_mesh":{}}
            with patch.object(f,"alignment_geometry",return_value=(None,{})),patch.object(f.local_face_fit,"TRIALS",{"mouth":((.2,.5,.1),)}),patch.object(f.local_face_fit,"score",side_effect=[.1,.05]),patch.object(f.local_face_fit,"candidate",return_value={"candidate_written":True}),patch.object(f,"GLB"),patch.object(f,"save_clay"),patch.object(f,"aligned_comparison",return_value=p/"candidate.jpg"),patch.object(f,"compare_aligned",return_value={}),patch.object(f,"non_regression",return_value=False),patch.object(f,"render_review") as review:
                f.regional_rounds(p/"photo.jpg",p/"anchor.glb",None,None,report,1)
            self.assertEqual(report["regional_status"],"NO_SAFE_IMPROVEMENT");review.assert_not_called()
    def test_nose_stage_rejects_overall_score_regression(self):
        def report(err):
            panel={"all":{"rmse":err},"groups":{g:{"rmse":err} for g in meshqa.GROUPS}}
            return {"status":"MEASURED","color":panel,"clay":panel}
        before, after=report(.03),report(.031)
        with tempfile.TemporaryDirectory() as tmp:
            p=Path(tmp);state={"best_model":str(p/"model.glb"),"best_aligned":str(p/"aligned.jpg"),"best_confirm":str(p/"confirm.jpg"),"best_face_mesh":before}
            with patch.object(f,"alignment_geometry",return_value=(None,{})),patch.object(f.local_face_fit,"TRIALS",{"nose":((.35,.65,.10),)}),patch.object(f.local_face_fit,"score",side_effect=[.1,.05]),patch.object(f.local_face_fit,"candidate",return_value={"candidate_written":True}),patch.object(f,"GLB"),patch.object(f,"save_clay"),patch.object(f,"aligned_comparison",return_value=p/"candidate.jpg"),patch.object(f,"compare_aligned",return_value=after),patch.object(f,"non_regression",return_value=True),patch.object(f,"render_review") as review:
                f.regional_rounds(p/"photo.jpg",p/"anchor.glb",None,None,state,1)
            self.assertEqual(state["regional_rounds"][0]["reason"],"Overall geometry score regression")
            review.assert_not_called()

    def test_bad_analysis_writes_failure_report(self):
        with tempfile.TemporaryDirectory() as tmp:
            p=Path(tmp);photo=p/"photo.jpg";output=p/"model.glb";Image.new("RGB",(500,500)).save(photo)
            with patch.object(f,"ai_json",return_value={"usable":False}):r=f.run(photo,output,p/"base.glb")
            self.assertEqual(r["technical_status"],"FAIL");self.assertFalse(output.exists());self.assertTrue((p/"model-flow.json").exists())

if __name__=="__main__":unittest.main()
