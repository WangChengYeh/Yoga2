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

def analysis():
    p=[[.35,.35],[.65,.35],[.5,.48],[.5,.52],[.4,.62],[.6,.62],[.5,.60],[.5,.65],[.5,.8]]
    return {"usable":True,"glasses":True,"keep_hair":False,"landmarks":dict(zip(f.NAMES,p)),"warnings":[]}

class FlowTest(unittest.TestCase):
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
    def test_bad_analysis_writes_failure_report(self):
        with tempfile.TemporaryDirectory() as tmp:
            p=Path(tmp);photo=p/"photo.jpg";output=p/"model.glb";Image.new("RGB",(500,500)).save(photo)
            with patch.object(f,"ai_json",return_value={"usable":False}):r=f.run(photo,output,p/"base.glb")
            self.assertEqual(r["technical_status"],"FAIL");self.assertFalse(output.exists());self.assertTrue((p/"model-flow.json").exists())

if __name__=="__main__":unittest.main()
