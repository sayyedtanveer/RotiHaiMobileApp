const test = require('node:test');
const assert = require('node:assert/strict');
const ts = require('typescript');
const fs = require('node:fs');

test('Partner billing loads on demand, navigates months and separates previews from pending charges', async () => {
  const source = fs.readFileSync(require.resolve('../src/presentation/partner/screens/DirectBill.tsx'), 'utf8');
  const js = ts.transpileModule(source, {compilerOptions:{
    target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.React
  }}).outputText;
  const state = [], requests = [], buttons = [];
  let index, focus, result;
  const react = {
    createElement(type, props, ...children) {
      if (typeof type === 'function') return type(props);
      if (props?.onPress) buttons.push(props);
      return children.flat().join('');
    },
    useCallback: fn => fn,
    useState(initial) {
      const i=index++;
      if (!(i in state)) state[i]=initial;
      return [state[i], v=>state[i]=v];
    }
  };
  const modules = {
    react:{default:react,...react},
    'react-native':{StyleSheet:{create:x=>x}},
    '@react-navigation/native':{useFocusEffect:fn=>focus=fn},
    '../../../core/api/ApiClient':{apiClient:{get:async path=>{requests.push(path);return result}}},
    '../theme':{kitchen:{}}
  };
  const out={};
  new Function('require','exports',js)(key=>modules[key],out);
  function render(){index=0;buttons.length=0;return out.DirectBill()}
  render();focus();assert.equal(requests.length,0);
  buttons[0].onPress();
  const fees={base:0,orders:500,messages:115,total:615};
  result={hotels:[{id:'a',name:'Test Hotel',status:'active',statement:{
    terms:{name:'Direct India',metaCost:'actual'},count:{completed:1},messaging:{pending:false},fees
  },invoices:[{id:'abc12345',fees,day:'2026-10-01'}]}]};
  render();const cleanup=focus();await Promise.resolve();
  const view=render();
  for(const label of ['Test Hotel','₹6.15','₹1.15','#abc12345','No payment due']) assert.ok(view.includes(label),label);
  buttons.find(b=>b.accessibilityLabel==='Previous month').onPress();
  cleanup();result.hotels[0].statement.messaging.pending=true;result.hotels[0].invoices=[];
  render();focus();await Promise.resolve();
  assert.notEqual(requests[0],requests[1]);
  assert.match(render(),/Messaging is excluded/);
  assert.doesNotMatch(render(),/#abc12345/);
});
