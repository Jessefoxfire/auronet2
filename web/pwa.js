/* Install UI is available before sign-in; no account data is stored offline. */
(() => {
 if(!('serviceWorker' in navigator)||!window.isSecureContext)return;
 const social=!!document.querySelector('meta[name="auronet-app"][content="social"]');document.documentElement.classList.toggle('social-context',social);
 const standalone=matchMedia('(display-mode: standalone)');let prompt,installed=standalone.matches||navigator.standalone===true;
 const button=document.createElement('button');button.type='button';button.className='pwa-install';button.textContent=social?'Install Social':'Install app';button.hidden=installed;
 (document.querySelector('.account-links')||document.querySelector('.footer-inner nav')||document.body).append(button);
 const dialog=document.createElement('dialog');dialog.className='pwa-install-dialog';dialog.setAttribute('aria-labelledby','pwa-install-title');dialog.innerHTML='<h2 id="pwa-install-title">Install Auronet2</h2><p>Keep your community on your home screen.</p><ul><li><strong>Android:</strong> open your browser menu and choose Install app or Add to Home screen.</li><li><strong>iPhone or iPad:</strong> open the Share menu and choose Add to Home Screen.</li><li><strong>Computer:</strong> use your browser’s install icon or install option.</li></ul><button type="button">Close</button>';if(social)dialog.innerHTML=dialog.innerHTML.replace('Install Auronet2','Install AuroSocial').replace('Keep your community on your home screen.','Your social feed, one tap from your home screen.');document.body.append(dialog);
 dialog.querySelector('button').onclick=()=>dialog.close();dialog.addEventListener('close',()=>button.focus());
 button.onclick=async()=>{if(prompt){const current=prompt;prompt=null;try{await current.prompt();const choice=await current.userChoice;if(choice.outcome==='accepted'){installed=true;button.hidden=true;}}catch{dialog.showModal();}}else dialog.showModal();};
 document.addEventListener('click',event=>{if(event.target.closest('[data-social-install]')){event.preventDefault();button.onclick();}});
 window.addEventListener('beforeinstallprompt',event=>{event.preventDefault();prompt=event;if(!installed)button.hidden=false;});
 window.addEventListener('appinstalled',()=>{installed=true;button.hidden=true;document.querySelectorAll('[data-social-install]').forEach(node=>node.hidden=true);prompt=null;if(dialog.open)dialog.close();});
 standalone.addEventListener('change',event=>{if(event.matches){installed=true;button.hidden=true;}});
 document.documentElement.classList.toggle('is-standalone',installed);
 const register=()=>navigator.serviceWorker.register(social?'/aurosocial/sw.js':'/sw.js',{scope:social?'/aurosocial/':'/',updateViaCache:'none'}).catch(()=>{});
 if(document.readyState==='complete')register();else window.addEventListener('load',register,{once:true});
})();
