from pathlib import Path

s = Path(__file__).with_name("pose.py").read_text()
s = s[: s.index(" ['tw07'")].rstrip()[:-1] + s[s.index("]]){\n   initial") + 1 :]
s = (
    s.replace("?-32", "?-58")
    .replace(
        "1,9,[[-.24,-.25,.32],[.025,-.045,-.06]]",
        "-4,-1,[[-.30,-.31,.29],[.065,-.04,-.09]]",
    )
    .replace("-.52", "-1.28")
    .replace("-turn*.8)", "-turn*.84);rot('Neck',z,-12)")
    .replace(
        "    aim(S+'Arm'",
        "    if(i){dirs[0]=[.70,-1,-.14];dirs[1]=[-1,-.75,.5];dirs[2]=[-1,-.5,-.05]}else{dirs[0]=[.03,-1,-.35];dirs[1]=[-.35,-1,.2];dirs[2]=[-.3,-1,.05]}\n    aim(S+'Arm'",
    )
)
exec(s)
