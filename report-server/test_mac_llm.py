"""python3 -m unittest report-server/test_mac_llm.py (npm run test:report-server): the LLM on the owner's Mac (docs/REMOTE.md 「用我的 Mac 當 AI」)."""
import json, os, shutil, stat, sys, tempfile, threading, time, unittest
sys.path.insert(0, os.path.dirname(__file__))
import mac_llm  # noqa: E402
from mac_llm import Claude, Failed, MacLLM, answer_of  # noqa: E402

GOOD = '{"say":"好，慢一點。","steps":[{"name":"speed","arguments":{"rate":0.5}}]}'
# A program that stands for `claude -p`: it writes what the test wants, and what it was started with and asked, for the test to look at.
FAKE = '''#!%s
import json, os, sys, time
at = os.path.dirname(os.path.abspath(__file__)); how = json.load(open(at + '/how.json'))
json.dump({'args': sys.argv[1:], 'env': sorted(os.environ), 'cwd': os.listdir('.')}, open(at + '/started.json', 'w'))
asked = sys.stdin.readline()
if not asked: sys.exit()
json.dump(json.loads(asked), open(at + '/asked.json', 'w'))
print('not json'); print(json.dumps({'type': 'system', 'subtype': 'init', 'tools': how.get('tools', []), 'mcp_servers': []}), flush=True)
time.sleep(how.get('takes', 0)); print(json.dumps({'type': 'result', 'subtype': 'success', 'is_error': False, 'result': '', **how['result']}), flush=True)
''' % sys.executable


class MacLLMTest(unittest.TestCase):
    def setUp(self):
        self.folder = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, self.folder, True)
        self.program = os.path.join(self.folder, 'claude')
        with open(self.program, 'w') as f:
            f.write(FAKE)
        os.chmod(self.program, stat.S_IRWXU)
        self.mac = MacLLM(self.folder, Claude(self.program), wait=3)
        self.addCleanup(self.mac.rest)
        self.mac.turn(True)
        self.says({'result': GOOD})

    def says(self, result, **how):
        with open(os.path.join(self.folder, 'how.json'), 'w') as f:
            json.dump({'result': result, **how}, f)

    def seen(self, name):
        with open(os.path.join(self.folder, name + '.json')) as f:
            return json.load(f)

    def ask(self, text='太快了', **more):
        return self.mac.answer({'text': text, 'commands': 'speed(rate)', 'context': '{}', **more})

    def test_off(self):
        self.mac.turn(False)
        self.assertEqual(self.ask(), {'failed': 'off'})
        self.assertFalse(os.path.exists(os.path.join(self.folder, 'started.json')), 'nothing was started')

    def test_answer(self):
        os.environ['ANTHROPIC_API_KEY'] = os.environ['GITHUB_TOKEN'] = 'secret-for-the-test'
        try:
            answer = self.ask(picture='QUJD')
        finally:
            del os.environ['ANTHROPIC_API_KEY'], os.environ['GITHUB_TOKEN']
        self.assertEqual((answer['say'], answer['steps']), ('好，慢一點。', [{'name': 'speed', 'arguments': {'rate': 0.5}}]))
        started, asked = self.seen('started'), self.seen('asked')
        args = started['args']
        self.assertEqual(args[args.index('--tools') + 1], '', 'no tools at all')
        self.assertEqual(args[args.index('--setting-sources') + 1], '')
        for flag in ('--strict-mcp-config', '--no-session-persistence', '--disable-slash-commands'):
            self.assertIn(flag, args)
        self.assertNotIn('--mcp-config', args)
        self.assertFalse(any('bypass' in a or 'dangerously' in a for a in args))
        self.assertFalse([k for k in started['env'] if ('TOKEN' in k or 'KEY' in k) and k not in mac_llm.QUICK], 'nothing secret of the host\'s goes along')
        self.assertEqual(started['cwd'], [], 'an empty folder')
        self.assertNotIn('太快了', json.dumps(args, ensure_ascii=False), 'not where any program on this Mac could read it')
        self.assertEqual([c['type'] for c in asked['message']['content']], ['image', 'text'])
        self.assertEqual(args[args.index('--model') + 1], mac_llm.SEES, 'a picture is for the one that looks at it')

    def test_issue_2338_quick_words(self):
        self.ask()
        started = self.seen('started')
        self.assertEqual(started['args'][started['args'].index('--model') + 1], mac_llm.MODEL)
        self.assertLessEqual(set(mac_llm.QUICK), set(started['env']))
        self.assertEqual(mac_llm.QUICK['MAX_THINKING_TOKENS'], '0', 'it thought for 3 to 5 s before its first word')

    def test_issue_2338_the_last_answer_counts(self):
        wrong = '{"say":"好。","steps":[{"name":"speed","arguments":{"rate":0.75}}]}'
        for text in ('```json\n' + wrong + '\n```\n\n等等，沒有 0.75。\n\n```json\n' + GOOD + '\n```', wrong + GOOD, '看到了 {不是 JSON} ' + GOOD + ' {"note":1}'):
            self.assertEqual(answer_of(text)['steps'], [{'name': 'speed', 'arguments': {'rate': 0.5}}], text)

    def test_tools_are_refused(self):
        self.says({'result': GOOD}, tools=['Bash'])
        self.assertEqual(self.ask(), {'failed': 'error'})

    def test_failures(self):
        for result, why in (({'is_error': True, 'api_error_status': 401, 'result': 'Failed to authenticate'}, 'login'), ({'is_error': True, 'result': "You've hit your session limit"}, 'limit'),
                            ({'is_error': True, 'api_error_status': 429, 'result': ''}, 'limit'), ({'is_error': True, 'result': 'overloaded'}, 'error'), ({'result': '我不會'}, 'error'), ({'result': '{"say":5}'}, 'error')):
            self.says(result)
            self.assertEqual(self.ask(), {'failed': why}, result)
        self.mac.llm = Claude(os.path.join(self.folder, 'nothing-here'))
        self.assertEqual(self.ask(), {'failed': 'error'})

    def test_slow_and_one_at_a_time(self):
        self.says({'result': GOOD}, takes=9)
        self.mac.wait = .8
        first = {}
        thread = threading.Thread(target=lambda: first.update(self.ask()))
        thread.start()
        time.sleep(.3)
        self.assertEqual(self.ask(), {'failed': 'busy'})
        began = time.time()
        thread.join()
        self.assertEqual(first, {'failed': 'slow'})
        self.assertLess(time.time() - began, 3, 'its program was ended')

    def test_too_much(self):
        for wrong in ({'text': ''}, {'text': '長' * 501}, {'text': 5}, {'context': 'x' * (60 << 10)}, {'picture': 'x' * (1 << 20)}, {'picture': '"},{'}):
            self.assertEqual(self.mac.answer({'text': '好', 'commands': '', 'context': '', **wrong}), {'failed': 'error'})
        self.assertFalse(os.path.exists(os.path.join(self.folder, 'started.json')))
        self.mac.asked.take = lambda *a: 60
        self.assertEqual(self.ask(), {'failed': 'limit'})

    def test_ready_and_rest(self):
        self.mac.make_ready('speed(rate)')
        program = self.mac.waiting[1]
        self.mac.make_ready('speed(rate)')
        self.assertIs(self.mac.waiting[1], program, 'one is enough')
        self.assertIn('say', self.ask())
        self.assertIsNone(self.mac.waiting)
        self.assertIsNotNone(program.returncode, 'used once, and gone')
        self.mac.make_ready('speed(rate)')
        program, folder = self.mac.waiting[1], self.mac.waiting[1].folder
        self.mac.rest()
        self.assertIsNotNone(program.returncode)
        self.assertFalse(os.path.exists(folder))

    def test_answer_of(self):
        self.assertEqual(answer_of('```json\n' + GOOD + '\n```')['say'], '好，慢一點。')
        self.assertEqual(answer_of('{"say":"a","steps":[1,{"name":2},{"name":"x","arguments":[]}]}'), {'say': 'a', 'steps': [{'name': 'x', 'arguments': {}}]})
        self.assertEqual(len(answer_of(json.dumps({'say': 'a' * 999, 'steps': [{'name': 'x'}] * 9}))['steps']), 4)
        for wrong in ('', '[]', '{', '{"say":""}', 'null'):
            self.assertIsNone(answer_of(wrong))

    def test_nothing_printed(self):
        with open(mac_llm.__file__, encoding='utf-8') as f:
            body = f.read().split('def main(')[0]
        for word in ('print(', 'logging', 'log_'):
            self.assertNotIn(word, body)


if __name__ == '__main__':
    unittest.main()
