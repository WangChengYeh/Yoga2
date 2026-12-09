"""Run the 34 voice-command prompts through LiteRT-LM, the way the app would.

  venv/bin/python run.py <model.litertlm> <label> [gpu|cpu]

Each sentence gets a fresh conversation (system prompt + examples + sentence),
so every answer pays the full prompt reading, as in the app. Thinking is off.
"""
import json, sys, time
import litert_lm as L

model_path, label = sys.argv[1], sys.argv[2]
backend_name = sys.argv[3] if len(sys.argv) > 3 else 'gpu'
backend = L.interfaces.GPU() if backend_name == 'gpu' else L.interfaces.CPU()
cases = json.load(open('prompts.json'))

t0 = time.time()
engine = L.Engine(model_path, backend=backend, max_num_tokens=2048)
load = time.time() - t0
print(f'{label} {backend_name}: loaded in {load:.1f}s', flush=True)

def text_of(msg):
    if isinstance(msg, dict):
        c = msg.get('content')
    else:
        c = getattr(msg, 'contents', None) or getattr(msg, 'content', None)
    if isinstance(c, str):
        return c
    if isinstance(c, list):
        return ''.join(x.get('text', '') if isinstance(x, dict) else str(getattr(x, 'text', x)) for x in c)
    return str(c or msg)

results = []
for case in cases:
    msgs = case['messages']
    system = msgs[0]['content']
    history = [{'role': m['role'], 'content': m['content']} for m in msgs[1:-1]]
    conv = engine.create_conversation(
        messages=history, system_message=system,
        thinking_config=L.ThinkingConfig(enable_thinking=False),
        sampler_config=L.SamplerConfig(top_k=1, temperature=0.0),
        max_output_tokens=12)
    t = time.time()
    reply = conv.send_message({'role': 'user', 'content': msgs[-1]['content']})
    seconds = time.time() - t
    out = text_of(reply).strip()
    conv.close()
    results.append({'text': case['text'], 'expect': case['expect'], 'reply': out, 'seconds': seconds})
    print(f"{seconds:5.2f}s  {case['text']} -> {out!r}", flush=True)

json.dump({'model': label, 'backend': backend_name, 'loadSeconds': load, 'results': results},
          open(f'result-{label}-{backend_name}.json', 'w'), ensure_ascii=False, indent=1)
engine.close()
