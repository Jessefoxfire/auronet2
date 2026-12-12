/* Bulletin graphics use only a public headline, a bundled typeface and our logo.
   No browser, native image library, external renderer or AI service is needed. */
export function createNewsCard(font) {
 const width=1200,height=630,encoder=new TextEncoder();let prepared;
 const unpack=async text=>new Uint8Array(await new Response(new Blob([Uint8Array.from(atob(text),c=>c.charCodeAt(0))]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
 function ready(){return prepared||=(async()=>({pixels:await unpack(font.pixels),logo:await unpack(font.logo)}))();}
 const crcTable=Array.from({length:256},(_,n)=>{let c=n;for(let i=0;i<8;i++)c=c&1?0xedb88320^(c>>>1):c>>>1;return c>>>0;});
 function chunk(type,data){const name=encoder.encode(type),out=new Uint8Array(data.length+12),view=new DataView(out.buffer);view.setUint32(0,data.length);out.set(name,4);out.set(data,8);let crc=0xffffffff;for(let i=4;i<out.length-4;i++)crc=crcTable[(crc^out[i])&255]^(crc>>>8);view.setUint32(out.length-4,(crc^0xffffffff)>>>0);return out;}
 function textWidth(text,size){return [...text].reduce((n,c)=>n+(font.glyphs[c]?.[5]??font.glyphs['?'][5])*size/font.size,0);}
 function linesFor(text,size,maxWidth){const lines=[];let line='';for(const word of text.split(/\s+/)){const next=line?line+' '+word:word;if(textWidth(next,size)<=maxWidth){line=next;continue;}if(line)lines.push(line);line='';for(const char of word){if(line&&textWidth(line+char,size)>maxWidth){lines.push(line);line='';}line+=char;}}if(line)lines.push(line);return lines;}
 function layout(title){let size=74,lines=linesFor(title,size,1072);while(size>36&&(lines.length>4||lines.length*size*1.22>338)){size-=2;lines=linesFor(title,size,1072);}return {size,lines};}
 async function render(value){
  const title=String(value||'').normalize('NFKC').replace(/\s+/g,' ').trim().slice(0,180),{pixels,logo}=await ready(),rgb=new Uint8Array(width*height*3);
  function rect(x,y,w,h,color){for(let row=Math.max(0,y);row<Math.min(height,y+h);row++)for(let col=Math.max(0,x);col<Math.min(width,x+w);col++){const at=(row*width+col)*3;rgb[at]=color[0];rgb[at+1]=color[1];rgb[at+2]=color[2];}}
  function draw(text,x,y,size,color){const scale=size/font.size;for(const char of text){const glyph=font.glyphs[char]||font.glyphs['?'],[offset,w,h,left,top,advance]=glyph;
   for(let dy=0;dy<Math.ceil(h*scale);dy++)for(let dx=0;dx<Math.ceil(w*scale);dx++){const px=Math.round(x+left*scale)+dx,py=Math.round(y+top*scale)+dy;if(px<0||px>=width||py<0||py>=height)continue;const alpha=pixels[offset+Math.min(h-1,Math.floor(dy/scale))*w+Math.min(w-1,Math.floor(dx/scale))]/255;if(!alpha)continue;const at=(py*width+px)*3;for(let c=0;c<3;c++)rgb[at+c]=Math.round(rgb[at+c]*(1-alpha)+color[c]*alpha);}
   x+=advance*scale;
  }}
  rect(0,0,width,height,[247,250,253]);rect(0,0,width,142,[48,72,134]);rect(0,142,width,6,[117,180,160]);
  for(let y=0;y<88;y++)for(let x=0;x<88;x++){const at=((27+y)*width+1048+x)*3,from=(y*88+x)*3;rgb.set(logo.subarray(from,from+3),at);}
  draw('Auronet2 News Bulletin',56,32,64,[255,255,255]);
  const fitted=layout(title);fitted.lines.forEach((line,i)=>draw(line,64,182+i*fitted.size*1.22,fitted.size,[39,65,86]));
  rect(64,555,1072,2,[196,213,224]);draw('www.auronet2.com',64,575,24,[58,91,111]);
  const scanlines=new Uint8Array(height*(width*3+1));for(let y=0;y<height;y++)scanlines.set(rgb.subarray(y*width*3,(y+1)*width*3),y*(width*3+1)+1);
  const packed=new Uint8Array(await new Response(new Blob([scanlines]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer()),header=new Uint8Array(13),view=new DataView(header.buffer);view.setUint32(0,width);view.setUint32(4,height);header[8]=8;header[9]=2;
  const parts=[new Uint8Array([137,80,78,71,13,10,26,10]),chunk('IHDR',header),chunk('iTXt',encoder.encode('Title\0\0\0\0\0'+title)),chunk('IDAT',packed),chunk('IEND',new Uint8Array())];
  return new Uint8Array(await new Blob(parts).arrayBuffer());
 }
 return {render,layout};
}
