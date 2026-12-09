"""The 34 voice commands with the fixed part of the prompt read only once.

  venv/bin/python -I cached.py <model.litertlm> <label> [gpu|cpu]

The system text and examples are the same for every command. They are read
once into a base session; each command clones it and reads only its own
sentence. Answers are compared with run.py's (full prompt every time).
"""
import json, sys, time
import litert_lm as L

model_path, label = sys.argv[1], sys.argv[2]
backend_name = sys.argv[3] if len(sys.argv) > 3 else 'gpu'
backend = L.interfaces.GPU() if backend_name == 'gpu' else L.interfaces.CPU()
cases = json.load(open('prompts.json'))

engine = L.Engine(model_path, backend=backend, max_num_tokens=2048)

# The app's own chat template, rendered once, split into the fixed part and the sentence part.
msgs = cases[0]['messages']
conv = engine.create_conversation(
    messages=[{'role': m['role'], 'content': m['content']} for m in msgs[1:-1]],
    system_message=msgs[0]['content'],
    thinking_config=L.ThinkingConfig(enable_thinking=False))
marker = 'QQSENTENCEQQ'
full = conv.render_message_to_string({'role': 'user', 'content': marker})
conv.close()
cut = full.rindex(marker)
turn = full.rfind('\n', 0, cut) + 1  # start of the line that opens the user turn
turn = full.rfind('\n', 0, turn - 1) + 1 if full[turn:cut] == '' else turn
prefix, before, after = full[:turn], full[turn:cut], full[cut + len(marker):]
print('prefix tokens', len(engine.tokenize(prefix)), '| sentence wrapper', repr(before), repr(after), flush=True)

base = engine.create_session(apply_prompt_template=False,
                             sampler_config=L.SamplerConfig(top_k=1, temperature=0.0),
                             max_output_tokens=12)
t = time.time()
base.run_prefill([prefix])
prefill_once = time.time() - t
print(f'{label} {backend_name}: fixed part read once in {prefill_once:.2f}s', flush=True)


def text_of(responses):
    texts = getattr(responses, 'texts', None)
    if texts:
        return texts[0]
    return str(responses)


results = []
for case in cases:
    t = time.time()
    s = base.clone()
    s.run_prefill([before + case['text'][:60] + after])
    out = text_of(s.run_decode()).strip()
    seconds = time.time() - t
    s.close()
    results.append({'text': case['text'], 'expect': case['expect'], 'reply': out, 'seconds': seconds})
    print(f"{seconds:5.2f}s  {case['text']} -> {out!r}", flush=True)

json.dump({'model': label + '-cached', 'backend': backend_name, 'loadSeconds': prefill_once, 'results': results},
          open(f'result-{label}-cached-{backend_name}.json', 'w'), ensure_ascii=False, indent=1)
base.close()
engine.close()
