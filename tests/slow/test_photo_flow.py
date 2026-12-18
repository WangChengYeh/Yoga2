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
            points=f.model_landmarks(dest)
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
            with patch.object(f,"ai_json",side_effect=[analysis(),{"observations":[],"uncertain":[],"recommendations":[]}]),patch.object(f,"generate_reference",return_value="test"),patch.object(f,"build",side_effect=build),patch.object(f,"guarded_fit",return_value={"accepted":False,"camera":[0]*6}),patch.object(f,"aligned_comparison",return_value="aligned.jpg"),patch.object(f,"GLB"),patch.object(f,"save_clay"),patch.object(f,"render_review",side_effect=review) as renders:
                r=f.run(photo,output,folder/"base.glb")
            self.assertEqual(r["technical_status"],"PASS");self.assertEqual(r["stage"],"human_review");self.assertEqual(r["identity_status"],"UNVERIFIED_REVIEW_REQUIRED");self.assertEqual(renders.call_count,2)
            with self.assertRaises(ValueError):f.run(photo,output,folder/"base.glb")
    def test_bad_analysis_writes_failure_report(self):
        with tempfile.TemporaryDirectory() as tmp:
            p=Path(tmp);photo=p/"photo.jpg";output=p/"model.glb";Image.new("RGB",(500,500)).save(photo)
            with patch.object(f,"ai_json",return_value={"usable":False}):r=f.run(photo,output,p/"base.glb")
            self.assertEqual(r["technical_status"],"FAIL");self.assertFalse(output.exists());self.assertTrue((p/"model-flow.json").exists())

if __name__=="__main__":unittest.main()
