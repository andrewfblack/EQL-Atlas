const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const { runInNewContext } = require('node:vm');

const source = readFileSync(path.join(__dirname, '..', 'EQLogTools.html'), 'utf8');
const section = (start, end) => source.slice(source.indexOf(start), source.indexOf(end));
const fn = name => source.match(new RegExp(`(?:async )?function ${name}\\([^]*?\\n\\}`))[0];
const data = section('const chatChannels=', 'function renderChatHistory()');
const plain = value => JSON.parse(JSON.stringify(value));
const stamp = '[Tue Jul 28 15:02:15 2026] ';
const parse = text => tools.parseChatLine(stamp + text);
const tools = runInNewContext(`${data}\n({parseChatLine,chatDelivery,chatMatches,readChatHistoryPage,validChatSettings,chatKeywordKey,chatSettings,groupTells,markTellRead,tellReplyCommand,chatMessageContext})`, { TextDecoder });

test('recognizes Legends chat forms and distinguishes outgoing tells and NPC replies', () => {
  for (const [line, channel, outgoing] of [
    ["Mira tells you, 'I’m ready'", 'private', false],
    ["You told Mira '[queued], I’m ready'", 'private', true],
    ["Mira tells the group, 'Ready?'", 'party', false],
    ["You tell your party, 'Yes'", 'party', true],
    ["Mira tells the guild, 'Ready?'", 'guild', false],
    ["You say to your guild, 'Yes'", 'guild', true],
    ["Mira tells the raid, 'Ready?'", 'raid', false],
    ["Mira tells NewPlayers:1, 'Ready?'", 'channel', false],
    ["Mira says, in an unknown tongue, 'Aha'", 'say', false],
    ['Mira says out of character, “Ready?”', 'ooc', false],
    ['Mira shouts, "Ready?"', 'shout', false],
    ["Mira auctions, 'WTS a bat wing'", 'auction', false],
  ]) {
    assert.equal(parse(line)?.channel, channel, line);
    assert.equal(parse(line)?.outgoing, outgoing, line);
  }
  assert.equal(parse("Mira tells you, 'that's 'all'.'").body, "that's 'all'.");
  assert.equal(parse("You told Mira '[queued], I’m ready'").to, 'Mira');
  assert.equal(parse("A vendor told you, 'Here's my price.'"), null);
  assert.equal(parse('You have slain a bat!'), null);
  assert.equal(tools.parseChatLine("Mira tells you, 'No timestamp'"), null);
});

test('rules match independently, use one tone and one speech flag, and ignore outgoing chat', () => {
  const settings = plain(tools.chatSettings);
  assert.ok(tools.validChatSettings(settings));
  assert.equal(tools.chatDelivery(parse("Mira tells you, 'Hello'"), 'Elan', settings).speech, false);
  settings.types.private = { notify:true, sound:'ping', speech:true };
  settings.types.mention = { notify:true, sound:'bell', speech:true };
  settings.keywords.push({ phrase:'camp check', notify:true, sound:'chime', speech:false });
  assert.deepEqual(plain(tools.chatDelivery(parse("Mira tells you, 'ELAN, Camp Check'"), 'Elan', settings)), {
    notices:['Private messages', 'Name mention', 'Keyword: camp check'], sound:'ping', speech:true,
  });
  assert.equal(tools.chatDelivery(parse("You told Mira, 'Elan, camp check'"), 'Elan', settings), null);
  assert.deepEqual(plain(tools.chatDelivery(parse("Mira says, 'Elanna'"), 'Elan', settings)), { notices:[], speech:false });
  settings.types.private.notify=false;
  assert.deepEqual(plain(tools.chatDelivery(parse("Mira tells you, 'Hello'"), 'Elan', settings)), { notices:[], speech:true });
  assert.equal(tools.validChatSettings({...settings,keywords:[{...settings.keywords[0],sound:'toString'}]}), false);
});

test('Norrath cues are valid alert choices and schedule short, distinct sounds', () => {
  let playing = [], legacy = [];
  const context = {
    state:'running', currentTime:5, destination:{},
    createOscillator() {
      const node = {frequency:{},connect(){},disconnect(){},start(at){this.begin=at;},stop(at){this.end=at;}};
      playing.push(node);
      return node;
    },
    createGain:() => ({gain:{setValueAtTime(){},exponentialRampToValueAtTime(){}},connect(){},disconnect(){}}),
  };
  const { cues, playChatTone } = runInNewContext(`${data}\n${fn('playChatTone')}\n${fn('playNorrathChatCue')}
    chatAudio=context;({cues:norrathChatSounds,playChatTone})`, {context,playAlertNotes:(_ctx,notes)=>legacy.push(plain(notes))});
  const signatures = new Set();
  const settings = plain(tools.chatSettings);
  for (const id of Object.keys(cues)) {
    settings.types.private = {notify:true,speech:false,sound:id};
    assert.ok(tools.validChatSettings(settings));
    assert.equal(tools.chatDelivery(parse("Mira tells you, 'Hi'"), 'Elan', settings).sound,id);
    playing = [];
    playChatTone(id);
    assert.ok(playing.length > 1);
    for (const node of playing) {
      assert.ok(node.frequency.value > 0 && node.begin >= 5 && node.end > node.begin && node.end < 5.4);
      node.onended();
    }
    signatures.add(JSON.stringify(playing.map(node=>[node.frequency.value,node.begin,node.end])));
  }
  assert.equal(signatures.size,5);
  playChatTone('chime');
  assert.deepEqual(legacy,[[660,880]]);
});

test('chat modes override delivery without changing saved rules', () => {
  const settings=plain(tools.chatSettings);
  settings.types.guild={notify:true,sound:'bell',speech:true};
  settings.types.mention={notify:true,sound:'ping',speech:true};
  const guild=parse("Mira tells the guild, 'Hi Elan'"),tell=parse("Mira tells you, 'Hi'"),before=plain(settings);
  const deliver=(row,mode)=>plain(tools.chatDelivery(row,'Elan',settings,mode));
  assert.deepEqual(deliver(guild,'normal'),{notices:['Guild messages','Name mention'],sound:'bell',speech:true});
  assert.deepEqual(deliver(guild,'camp'),{notices:['Name mention'],sound:'ping',speech:true});
  assert.deepEqual(deliver(guild,'raid'),{notices:['Guild messages','Name mention'],speech:false});
  assert.deepEqual(deliver(tell,'raid'),{notices:[],speech:true});
  assert.deepEqual(deliver(tell,'normal'),{notices:[],speech:false});
  assert.deepEqual(settings,before);
});

test('keyword filters require both phrases and match only the selected channel or named custom channel', () => {
  const settings=plain(tools.chatSettings), auction={phrase:'WTS',also:'Silk Sash',channel:'auction',cooldown:30,notify:true,sound:'ping',speech:false};
  const custom={phrase:'camp check',channel:'channel',detail:'TradeRoom',notify:true,sound:'none',speech:false};
  const legacy={phrase:'old rule',notify:true,sound:'none',speech:false};
  settings.keywords=[auction,custom,legacy];
  const labels=line=>plain(tools.chatDelivery(parse(line),'Elan',settings).notices);
  assert.ok(tools.validChatSettings(settings));
  assert.deepEqual(labels("Mira auctions, 'silk sash, Wts'"),['Keyword: WTS + Silk Sash']);
  assert.deepEqual(labels("Mira auctions, 'WTS some boots'"),[]);
  assert.deepEqual(labels("Mira tells the guild, 'WTS silk sash'"),[]);
  assert.deepEqual(labels("Mira tells TRADEroom:2, 'camp check'"),['Keyword: camp check']);
  assert.deepEqual(labels("Mira tells OtherRoom:3, 'camp check'"),[]);
  assert.deepEqual(labels("Mira tells you, 'old rule'"),['Keyword: old rule']);
  assert.equal(tools.chatKeywordKey(auction),tools.chatKeywordKey({...auction,also:'wts',phrase:'silk sash'}));
  assert.notEqual(tools.chatKeywordKey(auction),tools.chatKeywordKey({...auction,channel:'guild'}));
  for (const invalid of [{cooldown:-1},{cooldown:3601},{cooldown:1.5},{channel:'toString'},{detail:'TradeRoom'},{also:1337}]) {
    assert.equal(tools.validChatSettings({...settings,keywords:[{...auction,...invalid}]}),false);
  }
});

test('keyword cooldowns are independent and AFK does not consume them', () => {
  const settings=plain(tools.chatSettings), cooldowns=new WeakMap();
  settings.keywords=[{phrase:'WTS',channel:'auction',cooldown:30,notify:true,sound:'ping',speech:true},
    {phrase:'sash',channel:'auction',cooldown:5,notify:true,sound:'none',speech:false}];
  const deliver=(now,mode='normal')=>plain(tools.chatDelivery(parse("Mira auctions, 'WTS sash'"),'Elan',settings,mode,cooldowns,now));
  assert.deepEqual(deliver(0,'afk'),{notices:[],speech:false,recap:false});
  assert.deepEqual(deliver(1),{notices:['Keyword: WTS','Keyword: sash'],sound:'ping',speech:true});
  assert.deepEqual(deliver(2),{notices:[],speech:false});
  assert.deepEqual(deliver(5001),{notices:['Keyword: sash'],speech:false});
  assert.deepEqual(deliver(30001),{notices:['Keyword: WTS','Keyword: sash'],sound:'ping',speech:true});
});

test('AFK records only incoming tells and whole-name mentions, never plays alerts, and keeps a bounded recap', () => {
  const watch={identity:{name:'Elan'},chat:{unreadTells:new Set(),rows:[]}};
  const noAlert=()=>assert.fail('AFK chat must be silent');
  const {trackLiveChat,setMode}=runInNewContext(`${data}\nchatMode='afk';
    chatSettings.types.mention={notify:true,sound:'ping',speech:true};chatSettings.types.private={notify:true,sound:'bell',speech:true};
    ({trackLiveChat,setMode:mode=>{chatMode=mode;}})`, {
    renderChatHistory:()=>{},pushNotice:noAlert,speakChat:noAlert,playChatTone:noAlert,
  });
  trackLiveChat(watch,[stamp+"Mira tells you, 'Wake up, Elan'",stamp+"Tavi says, 'Elan!'",stamp+"Tavi says, 'Elanna'",stamp+"You told Mira, 'Elan'"]);
  assert.deepEqual(plain(watch.awayChat.map(row=>row.body)),['Elan!','Wake up, Elan']);
  assert.equal(watch.chat.unreadTells.size,1);
  trackLiveChat(watch,Array.from({length:202},(_,i)=>stamp+`Mira tells you, 'Tell ${i}'`));
  assert.equal(watch.awayChat.length,200);
  assert.equal(watch.awayChat[0].body,'Tell 201');
  assert.equal(watch.awayChat.at(-1).body,'Tell 2');
  setMode('normal');
  trackLiveChat(watch,[stamp+"Tavi says, 'Back yet?'" ]);
  assert.equal(watch.awayChat[0].body,'Tell 201');
});

test('history pages preserve CRLF and UTF-8 records without overlap, and filter by channel or player', async () => {
  const file = new Blob([
    stamp + "Mira tells you, 'café'\r\n",
    stamp + "You told Mira, 'On my way'\r\n",
    stamp + "Mira tells the guild, 'hello all'\r\n",
    stamp + "Mira says, 'unfinished",
  ]);
  const recent = await tools.readChatHistoryPage(file, file.size, 115);
  const older = await tools.readChatHistoryPage(file, recent.before, 170);
  assert.deepEqual(plain(recent.rows.map(row => row.body)), ['hello all']);
  assert.deepEqual(plain(older.rows.map(row => row.body)), ['On my way', 'café']);
  assert.equal(older.before, 0);
  assert.ok(tools.chatMatches(older.rows[0], 'mira', 'private'));
  assert.ok(tools.chatMatches(older.rows[1], 'café', 'private'));
  assert.ok(!tools.chatMatches(recent.rows[0], 'mira', 'private'));
});

test('the watcher announces only new incoming lines, including UTF-8 split across reads', async () => {
  const notices = [], spoken = [], tones = [], links = [];
  const noop = () => {};
  let bytes = Buffer.from(stamp + "Mira tells you, 'old message'\n" + 'x'.repeat(200) + '\n');
  const watch = { offset:null, handle:{ getFile:async () => new Blob([bytes]) }, identity:{ name:'Elan' } };
  const readLog = runInNewContext(`${data}\n${fn('restoreRecentZone')}\n${fn('readLog')}
    chatSettings.types.private={notify:true,sound:'ping',speech:true};chatAudio={state:'running'};readLog`, {
    TextDecoder, logWatch:watch, logChunkSize:128, logLoading:/^LOADING/, logWelcome:/^Welcome/, logLogout:/^Logout/, logEntered:/^You have entered/,
    lastPosition:null, canUseLogs:() => true, renderChatHistory:noop, renderSessionHud:noop, renderLog:noop, draw:noop, applyLogLine:noop,
    trackSessionLine:noop, stopChatSpeech:noop, vendorRows:[], performance:{now:()=>1000},
    pushNotice:(category,body,_owner,_turn,share)=>{
      assert.equal(share,false);notices.push([category,body]);return {append:(...nodes)=>links.push(nodes)};
    },
    speakChat:text=>spoken.push(text), playChatTone:tone=>tones.push(tone), document:{createElement:()=>({setAttribute(){}})},
  });
  await readLog(watch);
  assert.equal(watch.chat.rows[0].body, 'old message');
  assert.equal(watch.chat.unreadTells.size, 0);
  assert.deepEqual(spoken, []);
  bytes = Buffer.concat([bytes, Buffer.from(stamp + "Mira tells you, 'caf"), Buffer.from([0xc3])]);
  await readLog(watch);
  assert.deepEqual(notices, []);
  bytes = Buffer.concat([bytes, Buffer.from([0xa9]), Buffer.from("'\r\n" + stamp + "You told Mira, 'Thanks'\r\n")]);
  await readLog(watch);
  await readLog(watch);
  assert.deepEqual(notices, [['Private messages', 'Mira: café']]);
  assert.deepEqual(spoken, ['Mira says: café']);
  assert.deepEqual(tones, ['ping']);
  assert.deepEqual(links.map(([button])=>button.textContent), ['Open conversation']);
  const oldScope=watch.chat.tellScope;
  assert.deepEqual(plain([...watch.chat.unreadTells].map(row=>row.body)), ['café']);
  const replacement = stamp + "Mira tells you, 'replacement'\n";
  bytes = Buffer.from(replacement);
  await readLog(watch);
  assert.deepEqual(plain(watch.chat.rows.map(row => row.body)), ['replacement']);
  assert.equal(watch.chat.unreadTells.size, 0);
  assert.notEqual(watch.chat.tellScope, oldScope);
  assert.deepEqual(spoken, ['Mira says: café']);
  bytes = Buffer.from(replacement + stamp + "Mira tells you, 'new'\n");
  await readLog(watch);
  assert.deepEqual(spoken, ['Mira says: café', 'Mira says: new']);
});

test('tell threads group both directions by player, and marking one read leaves others unread', () => {
  const incoming = parse("mIrA tells you, 'Hi'"), other = parse("Tavi tells you, 'Camping?'"),
    sent = parse("You told Mira, 'Hello'"), party = parse("Mira tells the group, 'Hello'"),
    old = parse("Mira tells you, 'An old tell'"), chat={unreadTells:new Set([incoming,other])};
  const grouped = tools.groupTells([incoming,other,sent,party,old],chat.unreadTells);
  assert.deepEqual([...grouped.keys()], ['mira','tavi']);
  assert.deepEqual(plain(grouped.get('mira').rows.map(row=>row.body)), ['Hi','Hello','An old tell']);
  assert.equal(grouped.get('mira').unread, 1);
  tools.markTellRead(chat,'mira');
  assert.deepEqual([...chat.unreadTells],[other]);
  assert.equal(tools.tellReplyCommand('Mira'), '/tell Mira ');
  assert.equal(tools.tellReplyCommand('Freeport.Mira'), ';tell Freeport.Mira ');
  assert.equal(tools.tellReplyCommand('Mira\n/camp'), '');
});

test('message context ignores search filters but stays in the same tell thread or custom channel', () => {
  const hit=parse("Mira tells you, 'Silk sash'"), older=parse("You told mira, 'Which loot?'"),
    newer=parse("MIRA tells you, 'It dropped'"),other=parse("Tavi tells you, 'No'"),guild=parse("Mira tells the guild, 'Hold on'");
  const history=[other,newer,hit,guild,older,other,parse("Mira tells you, 'An earlier tell'")];
  assert.deepEqual(history.filter(row=>tools.chatMatches(row,'silk','private')),[hit]);
  const context=tools.chatMessageContext(history,plain(hit),1);
  assert.equal(context.found,true);
  assert.equal(context.target,hit);
  assert.deepEqual(plain(context.rows.map(row=>row.body)),['Which loot?','Silk sash','It dropped']);
  const channel=parse("Mira tells General:1, 'Anyone around?'"), same=parse("Tavi tells GENERAL:2, 'Here'"),
    different=parse("Mira tells TradeRoom:3, 'Check this out'");
  assert.deepEqual(plain(tools.chatMessageContext([same,different,channel],channel).rows.map(row=>row.body)),['Anyone around?','Here']);
  const missing=tools.chatMessageContext([other],hit);
  assert.equal(missing.found,false);
  assert.deepEqual(plain(missing.rows),[plain(hit)]);
});

test('bookmarks persist separately per character and failed saves leave the list unchanged', () => {
  const store=new Map(), status={}, first={identity:{key:'eqlog_elan_freeport.txt'}}, other={identity:{key:'eqlog_mira_freeport.txt'}};
  let blocked=false;
  const {readChatBookmarks,toggleChatBookmark,saveChatBookmarks}=runInNewContext(`${data}\n({readChatBookmarks,toggleChatBookmark,saveChatBookmarks})`, {
    logWatch:first,$:()=>status,renderChatHistory:()=>{},localStorage:{
      getItem:key=>store.get(key),setItem:(key,value)=>{if(blocked) throw Error('quota');store.set(key,value);},removeItem:key=>store.delete(key),
    },
  });
  const row=parse("Mira tells you, 'Meet in Freeport'");
  toggleChatBookmark(first,row);
  assert.match(status.textContent,/bookmarked/);
  assert.deepEqual(plain(readChatBookmarks(first.identity.key)),[plain(row)]);
  assert.equal(readChatBookmarks(other.identity.key).length,0);
  assert.equal(saveChatBookmarks(other,[{...row,body:'Another character'}]),true);
  blocked=true;
  toggleChatBookmark(first,parse("Mira tells you, 'New note'"));
  assert.match(status.textContent,/Could not save/);
  assert.equal(first.bookmarks.length,1);
  blocked=false;
  toggleChatBookmark(first,plain(row));
  assert.equal(readChatBookmarks(first.identity.key).length,0);
  assert.equal(readChatBookmarks(other.identity.key)[0].body,'Another character');
});

test('incoming tells earn unread badges with notifications off unless their thread is already in view', () => {
  const watch={identity:{name:'Elan'},chat:{unreadTells:new Set(),rows:[]}};
  const trackLiveChat=runInNewContext(`${data}\nchatView='tells';activeTell='mira';trackLiveChat`, {
    renderChatHistory:()=>{},pushNotice:()=>assert.fail('notices are off'),
    $:()=>({scrollTop:0,value:''}),document:{hasFocus:()=>true,querySelector:()=>null},
  });
  trackLiveChat(watch,[stamp+"Mira tells you, 'already in view'",stamp+"Tavi tells you, 'new thread'",stamp+"You told Tavi, 'reply'"]);
  assert.deepEqual(plain([...watch.chat.unreadTells].map(row=>row.body)),['new thread']);
});

test('notification opens the matching thread and rejects a notification from an old watch', () => {
  const opened=[], chat={tellScope:Symbol(),rows:[parse("Mira tells you, 'hello'")],unreadTells:new Set()};
  chat.unreadTells.add(chat.rows[0]);
  const watch={chat},elements=new Map(),element=()=>({setAttribute(){},focus(){},hidePopover(){opened.push('dismissed');}});
  const setLink=runInNewContext(`${data}\naddTellNoticeLink`, {
    logWatch:watch,document:{createElement:element},$:id=>{if (!elements.has(id)) elements.set(id,element());return elements.get(id);},
    selectSidebarTab:(tab,options)=>opened.push([tab,options.reveal]),
  });
  const items=[];
  setLink({append:(...nodes)=>items.push(...nodes)},chat.tellScope,'mira');
  items[0].onclick();
  assert.deepEqual(opened,['dismissed',['tabChat',true]]);
  assert.equal(chat.unreadTells.size,0);
  watch.chat={...chat,tellScope:Symbol()};
  items[0].onclick();
  assert.match(items[1].textContent,/no longer/);
  assert.equal(opened.length,2);
});

test('speech uses only local voices and cancels queued messages when stopped', () => {
  const spoken = [], local = { voiceURI:'installed', lang:'en', localService:true }, remote = { voiceURI:'cloud', default:true, localService:false };
  const synth = { getVoices:() => [remote,local], speak:utterance => spoken.push(utterance), cancel:() => spoken.push('stopped') };
  const { speakChat, stopChatSpeech } = runInNewContext(`${data}\n${fn('localChatVoices')}\n${fn('speakChat')}\n${fn('stopChatSpeech')}
    chatSettings.voice='cloud';({speakChat,stopChatSpeech})`, {
    window:{ speechSynthesis:synth, SpeechSynthesisUtterance:class {} },
    SpeechSynthesisUtterance:class { constructor(text) { this.text=text; } },
  });
  assert.equal(speakChat('Mira says: Hello'), true);
  assert.equal(spoken[0].voice, local);
  assert.equal(spoken[0].text, 'Mira says: Hello');
  stopChatSpeech();
  assert.equal(spoken[1], 'stopped');
  synth.getVoices=() => [remote];
  assert.equal(speakChat('Do not send this to a cloud voice'), false);
  assert.equal(spoken.length, 2);
});
