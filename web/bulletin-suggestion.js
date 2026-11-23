/* Local suggestions do not send message text to an AI service or change publishing settings. */
(() => {
 function assess(value){const text=String(value||'').slice(0,22000).toLowerCase();if(text.trim().length<25)return false;
  const urgent=/\b(urgent|deadline|cancelled|canceled|closure|power cut|water supply|road closure|registration closes|last date|emergency|safety notice)\b/.test(text.replace(/\bnot urgent\b/g,''));
  const community=/\b(community|residents|auroville|auronet2?|members)\b/.test(text),action=/\b(launch|released?|review|feedback|meeting|gathering|announcement|important|reminder|notice|registration|invited|invitation|today|tomorrow)\b/.test(text);
  return urgent||community&&action;
 }
 window.AuroBulletinSuggestion={assess};
})();
