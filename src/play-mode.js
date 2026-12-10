// 娛樂模式: the coach leaves the mat and walks, turns, jumps and dances on an open map when the
// person asks (voice: 「打開娛樂模式」, then 「向左轉九十度」「往前走兩公尺」…, or the button).
// The course pauses; the practice AI is unchanged. The same tools are on the page as
// window.__yoga2Tools (list / call), in the MCP tool shape, for any AI that drives the page.
import * as THREE from 'three';
import { COACH_TOOLS, checkTool, describeTool } from './coach-tools.js?v=0.13.2';
import { createPlayCoach } from './play-motion.js?v=0.13.2';
import { createPlayWorld } from './play-world.js?v=0.13.2';

const SKY = 0xcfe3ee;
export const PLAY_TOOL = Object.freeze({ name: 'set_play_mode', description: '打開或關閉娛樂模式；只有打開時教練才會離開瑜伽墊走動。', inputSchema: { type: 'object', properties: { on: { type: 'boolean' } }, required: ['on'] } });
export function setupPlayMode({ document, scene, coachStage, camera, controls, lights, lowPower = false, onChange = () => {}, onRuntime = () => {} }) {
  const coach = createPlayCoach();
  const world = createPlayWorld({ lowPower }); scene.add(world);
  const mat = coachStage.getObjectByName('Yoga2PracticeMat');
  const button = document.getElementById('play-mode');
  const keyBase = lights?.key ? lights.key.position.clone() : null;
  if (lights?.key) scene.add(lights.key.target);
  const last = new THREE.Vector3(), now = new THREE.Vector3();
  let active = false, savedBackground = null;

  function setMode(on) {
    on = Boolean(on);
    if (on === active) return on ? '已經在娛樂模式了，可以叫我走路、轉身、跳或跳舞。' : '';
    active = on;
    coach.reset();
    if (mat) (on ? scene : coachStage).attach(mat); // the mat stays where it is while the coach walks
    world.visible = on;
    if (on) { savedBackground = scene.background; scene.background = new THREE.Color(SKY); } else scene.background = savedBackground;
    coachStage.position.set(0, 0, 0); coachStage.rotation.y = 0; last.set(0, 0, 0);
    if (lights?.key && keyBase) { lights.key.position.copy(keyBase); lights.key.target.position.set(0, 0, 0); }
    button?.setAttribute('aria-pressed', String(on));
    if (button) button.textContent = on ? '離開娛樂模式' : '娛樂模式';
    document.documentElement.dataset.playMode = on ? 'on' : 'off';
    onRuntime('play-mode', { phase: on ? 'on' : 'off' });
    onChange(on);
    return on ? '進入娛樂模式。可以說「向左轉九十度」「往前走兩公尺」「跳三下」「跳舞」「回到瑜伽墊」。' : '離開娛樂模式，回到練習。';
  }
  function run(steps) {
    if (!active || !steps?.length) return null;
    coach.run(steps);
    return `好，${steps.map(describeTool).join('，再')}。`;
  }
  button?.addEventListener('click', () => setMode(!active));

  // Each frame while active: move the stage, keep the camera and the shadow with the coach.
  function update(dt) {
    if (!active) return null;
    const motion = coach.update(dt), s = coach.state;
    coachStage.position.set(s.x, s.y, s.z); coachStage.rotation.y = s.heading;
    now.set(s.x, 0, s.z);
    const moved = now.clone().sub(last);
    if (moved.lengthSq() > 0) { camera.position.add(moved); controls.target.add(moved); last.copy(now); }
    if (lights?.key && keyBase) { lights.key.position.copy(keyBase).add(now); lights.key.target.position.copy(now); }
    return motion;
  }

  // The tools on the page, MCP-shaped: list() → [{name, description, inputSchema}], call(name, args).
  const api = {
    list: () => [PLAY_TOOL, ...COACH_TOOLS].map(t => ({ ...t })),
    call(name, args = {}) {
      if (name === 'set_play_mode') return { ok: true, text: setMode(args?.on !== false) };
      if (!active) return { ok: false, error: '請先打開娛樂模式（set_play_mode）。' };
      const step = checkTool(name, args);
      if (!step) return { ok: false, error: `看不懂的工具或參數：${name}` };
      return { ok: true, text: run([step]), arguments: step.arguments };
    },
    get state() { return { active, ...coach.state }; },
  };
  return { setMode, run, update, active: () => active, api, get state() { return api.state; } };
}
