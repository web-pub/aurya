import { initializeTestEnvironment, assertSucceeds as ok, assertFails as non } from '@firebase/rules-unit-testing';
import { readFileSync } from 'node:fs';
import { doc, getDoc, setDoc, updateDoc, getDocs, collection, addDoc, deleteDoc, setLogLevel } from 'firebase/firestore';
setLogLevel('silent');
const env = await initializeTestEnvironment({ projectId:'demo-aurya', firestore:{ rules: readFileSync('firestore.rules','utf8') } });
const ctx=(id,t)=>env.authenticatedContext(id,{ firebase:{sign_in_provider:'password'}, ...t }).firestore();
const hier=new Date(Date.now()-864e5), demain=new Date(Date.now()+864e5);
const art=(d,b)=>({titre:'t',titreSeo:'',description:'',enBref:'e',theme:'monde',contenu:'c',datePublication:d,brouillon:b});
await env.withSecurityRulesDisabled(async c=>{ const d=c.firestore();
 await setDoc(doc(d,'admins/adm'),{}); await setDoc(doc(d,'auryaUsers/m1'),{profile:{prenom:'A'}}); await setDoc(doc(d,'auryaUsers/m2'),{profile:{prenom:'B'}});
 await setDoc(doc(d,'articles_blog/paru'),art(hier,false)); await setDoc(doc(d,'articles_blog/avenir'),art(demain,false)); await setDoc(doc(d,'articles_blog/brou'),art(hier,true));
 await setDoc(doc(d,'articles_blog_index/ids'),{ids:[],maj:hier}); await setDoc(doc(d,'infos_membres/i'),{titre:'t',texte:'x',date:hier}); });
const pub=env.unauthenticatedContext().firestore(), adm=ctx('adm',{}), m1=ctx('m1',{email_verified:false}), neufOK=ctx('n1',{email_verified:true}), neufNon=ctx('n2',{email_verified:false});
const T=[
['inscription, e-mail confirmé',()=>ok(setDoc(doc(neufOK,'auryaUsers/n1'),{profile:{prenom:'N'}},{merge:true}))],
['inscription, e-mail non confirmé refusée',()=>non(setDoc(doc(neufNon,'auryaUsers/n2'),{profile:{prenom:'N'}}))],
['créer la fiche d’un autre refusé',()=>non(setDoc(doc(neufOK,'auryaUsers/zz'),{profile:{}}))],
['se créer archivé/champ inconnu refusé',()=>non(setDoc(doc(ctx('n3',{email_verified:true}),'auryaUsers/n3'),{profile:{},role:'admin'}))],
['se nommer admin refusé',()=>non(setDoc(doc(neufOK,'admins/n1'),{}))],
['ancien membre modifie sa fiche',()=>ok(updateDoc(doc(m1,'auryaUsers/m1'),{'profile.blogVuLe':'x'}))],
['membre lit un autre refusé',()=>non(getDoc(doc(m1,'auryaUsers/m2')))],
['membre liste refusé',()=>non(getDocs(collection(m1,'auryaUsers')))],
['admin crée une fiche',()=>ok(setDoc(doc(adm,'auryaUsers/m3'),{profile:{},items:[],projects:[],actuals:{}}))],
['article paru lisible',()=>ok(getDoc(doc(pub,'articles_blog/paru')))],
['article à venir caché',()=>non(getDoc(doc(pub,'articles_blog/avenir')))],
['brouillon caché',()=>non(getDoc(doc(pub,'articles_blog/brou')))],
['article absent : 403',()=>non(getDoc(doc(pub,'articles_blog/rien')))],
['liste publique refusée',()=>non(getDocs(collection(pub,'articles_blog')))],
['admin écrit un article',()=>ok(setDoc(doc(adm,'articles_blog/n'),art(demain,true)))],
['titre Google trop long refusé',()=>non(setDoc(doc(adm,'articles_blog/n'),{...art(demain,true),titreSeo:'x'.repeat(61)}))],
['membre écrit un article refusé',()=>non(setDoc(doc(m1,'articles_blog/n'),art(hier,false)))],
['index lisible',()=>ok(getDoc(doc(pub,'articles_blog_index/ids')))],
['infos lues par un membre',()=>ok(getDocs(collection(m1,'infos_membres')))],
['infos refusées au public',()=>non(getDocs(collection(pub,'infos_membres')))],
['infos refusées sans fiche',()=>non(getDocs(collection(neufNon,'infos_membres')))],
['ancienne demande publique refusée',()=>non(addDoc(collection(pub,'demandes'),{nom:'x'}))],
['admin écrit une info',()=>ok(setDoc(doc(adm,'infos_membres/j'),{titre:'t',texte:'x',date:hier}))],
['Google non lié refusé',()=>non(setDoc(doc(env.authenticatedContext('g',{email_verified:true,firebase:{sign_in_provider:'google.com'}}).firestore(),'auryaUsers/g'),{profile:{}}))],
];
let ko=0; for(const [n,f] of T){ try{ await f(); console.log('OK   ',n);}catch(e){ko++;console.log('ECHEC',n,e.message.slice(0,120));} }
console.log(ko?'GLOBAL ECHEC '+ko:'GLOBAL OK '+T.length); await env.cleanup(); process.exit(ko?1:0);
