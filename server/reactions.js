import reactionOptions from '../web/assets/reaction-options.json' with {type:'json'};
export const reactionEmojis=new Set(Object.values(reactionOptions).flat().flatMap(([emoji,,tones])=>tones?['','🏻','🏼','🏽','🏾','🏿'].map(tone=>tone?emoji.replace(/\uFE0F/g,'')+tone:emoji):[emoji]));
