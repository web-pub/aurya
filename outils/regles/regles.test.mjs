import { initializeTestEnvironment, assertSucceeds as ok, assertFails as non } from '@firebase/rules-unit-testing';
import { readFileSync } from 'node:fs';
import { doc, getDoc, setDoc, updateDoc, getDocs, collection, addDoc, deleteDoc, serverTimestamp, Timestamp, query, where, setLogLevel } from 'firebase/firestore';
setLogLevel('silent');
const env = await initializeTestEnvironment({ projectId:'demo-aurya', firestore:{ host:'127.0.0.1', port:8080, rules: readFileSync('firestore.rules','utf8') } });
const ctx=(id,t)=>env.authenticatedContext(id,{ firebase:{sign_in_provider:'password'}, ...t }).firestore();
const hier=new Date(Date.now()-864e5), demain=new Date(Date.now()+864e5);
const art=(d,b)=>({titre:'t',titreSeo:'',description:'',enBref:'e',theme:'monde',contenu:'c',image:'',imageAlt:'',motsCles:'',datePublication:d,brouillon:b});
await env.withSecurityRulesDisabled(async c=>{ const d=c.firestore();
 await setDoc(doc(d,'admins/sup'),{role:'super_admin'}); await setDoc(doc(d,'admins/adm'),{role:'admin'}); const vieux=Timestamp.fromMillis(Date.now()-400*864e5); await setDoc(doc(d,'auryaUsers/vieux'),{profile:{prenom:'V'}}); await setDoc(doc(d,'membres_fiches/vieux'),{prenom:'V',vuLe:vieux}); await setDoc(doc(d,'membres_fiches/m2'),{prenom:'B',vuLe:Timestamp.now()}); await setDoc(doc(d,'auryaUsers/m1'),{profile:{prenom:'A'}}); await setDoc(doc(d,'auryaUsers/m2'),{profile:{prenom:'B',consentementAdmin:true}}); await setDoc(doc(d,'mots_de_passe/m1'),{mdp:'x'}); await setDoc(doc(d,'membres_fiches/m1'),{prenom:'A',email:'',derniereConnexion:'',consentementAdmin:false,suppressionDemandee:false,archived:true}); await setDoc(doc(d,'chats/m1/messages/a'),{text:'x',senderId:'m1',ts:'2026'});
 await setDoc(doc(d,'articles_blog/paru'),art(hier,false)); await setDoc(doc(d,'articles_blog/avenir'),art(demain,false)); await setDoc(doc(d,'articles_blog/brou'),art(hier,true));
 await setDoc(doc(d,'articles_blog_index/ids'),{ids:[],maj:hier}); await setDoc(doc(d,'infos_membres/i'),{titre:'t',texte:'x',date:hier}); });
const pub=env.unauthenticatedContext().firestore(), adm=ctx('adm',{}), sup=ctx('sup',{}), m1=ctx('m1',{email_verified:false}), neufOK=ctx('n1',{email_verified:true}), neufNon=ctx('n2',{email_verified:false});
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
['admin sans accord : budget refusé',()=>non(getDoc(doc(adm,'auryaUsers/m1')))],
['admin avec accord : budget lu',()=>ok(getDoc(doc(adm,'auryaUsers/m2')))],
['admin : liste complète refusée',()=>non(getDocs(collection(adm,'auryaUsers')))],
['admin : liste des membres d’accord',()=>ok(getDocs(query(collection(adm,'auryaUsers'),where('profile.consentementAdmin','==',true))))],
['admin ne peut pas donner l’accord à la place du membre',()=>non(updateDoc(doc(adm,'auryaUsers/m1'),{'profile.consentementAdmin':true}))],
['admin lit les fiches',()=>ok(getDocs(collection(adm,'membres_fiches')))],
['membre met à jour sa fiche',()=>ok(setDoc(doc(m1,'membres_fiches/m1'),{prenom:'A',email:'a',derniereConnexion:'x',consentementAdmin:false,suppressionDemandee:false,vuLe:serverTimestamp()},{merge:true}))],
['fiche : en plus ou en moins accepté, montant refusé',async()=>{const v={prenom:'A',email:'a',derniereConnexion:'x',consentementAdmin:false,suppressionDemandee:false,vuLe:serverTimestamp()}, r=doc(m1,'membres_fiches/m1'); await ok(setDoc(r,{...v,etatBudget:'negatif'},{merge:true})); await non(setDoc(r,{...v,etatBudget:'-350'},{merge:true})); await non(setDoc(r,{...v,etatBudget:-350},{merge:true})); await non(setDoc(r,{...v,solde:-350},{merge:true}));}],
['membre antidate sa connexion : refusé',()=>non(updateDoc(doc(m1,'membres_fiches/m1'),{vuLe:Timestamp.fromMillis(1)}))],
['membre se désarchive : refusé',()=>non(updateDoc(doc(m1,'membres_fiches/m1'),{archived:false}))],
['membre lit une autre fiche : refusé',()=>non(getDoc(doc(m1,'membres_fiches/m2')))],
['coffre lu par le super admin',()=>ok(getDocs(collection(sup,'mots_de_passe')))],
['coffre lu par l’admin : refusé',()=>non(getDocs(collection(adm,'mots_de_passe')))],
['coffre : l’admin dépose un mot de passe par défaut',()=>ok(setDoc(doc(adm,'mots_de_passe/m9'),{identifiant:'x',mdp:'y',majLe:''}))],
['super admin crée un admin',()=>ok(setDoc(doc(sup,'admins/a2'),{role:'admin',identifiant:'Admin',mdpDefaut:'x'}))],
['super admin ne crée pas un autre super admin',()=>non(setDoc(doc(sup,'admins/a3'),{role:'superadmin',identifiant:'X',mdpDefaut:'x'}))],
['admin ne crée pas d’admin',()=>non(setDoc(doc(adm,'admins/a4'),{role:'admin',identifiant:'X',mdpDefaut:'x'}))],
['admin ne change pas son rôle',()=>non(updateDoc(doc(adm,'admins/adm'),{role:'superadmin'}))],
['admin ne liste pas les admins',()=>non(getDocs(collection(adm,'admins')))],
['admin par Google refusé, super admin par Google accepté',async()=>{const g=(id)=>env.authenticatedContext(id,{firebase:{sign_in_provider:'google.com'}}).firestore(); await non(getDocs(collection(g('adm'),'membres_fiches'))); await ok(getDocs(collection(g('sup'),'membres_fiches')));}],
['compte inactif depuis 1 an : supprimé par l’admin',()=>ok(deleteDoc(doc(adm,'auryaUsers/vieux')))],
['compte actif : suppression refusée à l’admin',()=>non(deleteDoc(doc(adm,'auryaUsers/m2')))],
['coffre lu par le membre : refusé',()=>non(getDoc(doc(m1,'mots_de_passe/m1')))],
['coffre écrit par le membre : refusé',()=>non(setDoc(doc(m1,'mots_de_passe/m1'),{mdp:'y'}))],
['compte à identifiant : dépose sa copie au coffre, sans la relire ni toucher à une autre',async()=>{const i=ctx('i1',{email:'lea@membres.aurya-app.local'}); const v={identifiant:'lea',mdp:'dixcaract1',majLe:''}; await ok(setDoc(doc(i,'mots_de_passe/i1'),v)); await non(getDoc(doc(i,'mots_de_passe/i1'))); await non(setDoc(doc(i,'mots_de_passe/i2'),v)); await non(setDoc(doc(i,'mots_de_passe/i1'),{...v,autre:1}));}],
['compte avec adresse e-mail : rien au coffre',()=>non(setDoc(doc(ctx('e1',{email:'x@exemple.be',email_verified:true}),'mots_de_passe/e1'),{identifiant:'x',mdp:'y',majLe:''}))],
['photo extérieure refusée',()=>non(setDoc(doc(adm,'articles_blog/n'),{...art(demain,true),image:'https://x/y.png'}))],
['membre supprime la fiche d’un autre : refusé',()=>non(deleteDoc(doc(m1,'auryaUsers/m2')))],
['charte : versions créées par l’admin, dans l’ordre, jamais modifiées',async()=>{const v=n=>({version:n,texte:'t',creeLe:serverTimestamp()}); await non(setDoc(doc(m1,'charte_versions/1'),v(1))); await non(setDoc(doc(adm,'charte_versions/2'),v(2))); await ok(setDoc(doc(adm,'charte_versions/1'),v(1))); await ok(setDoc(doc(adm,'charte_versions/2'),v(2))); await non(setDoc(doc(adm,'charte_versions/1'),v(1))); await non(updateDoc(doc(sup,'charte_versions/1'),{texte:'x'})); await non(deleteDoc(doc(sup,'charte_versions/1'))); await ok(getDocs(collection(m1,'charte_versions'))); await non(getDocs(collection(pub,'charte_versions')));}],
['charte : le membre accepte pour lui seul, preuve figée',async()=>{const a=(u,v,x={})=>({uid:u,version:v,luEtCompris:true,decideSeul:true,accepteLe:serverTimestamp(),...x}), r=doc(m1,'chartes_acceptees/m1_2'); await ok(getDoc(r)); await non(setDoc(r,a('m1',2,{decideSeul:false}))); await non(setDoc(r,a('m1',2,{accepteLe:Timestamp.fromMillis(0)}))); await non(setDoc(doc(m1,'chartes_acceptees/m1_9'),a('m1',9))); await non(setDoc(doc(m1,'chartes_acceptees/m2_2'),a('m2',2))); await non(setDoc(doc(adm,'chartes_acceptees/m1_2'),a('m1',2))); await ok(setDoc(r,a('m1',2))); await non(setDoc(r,a('m1',2))); await non(deleteDoc(r)); await non(deleteDoc(doc(adm,'chartes_acceptees/m1_2'))); await non(getDoc(doc(m1,'chartes_acceptees/m2_2'))); await non(getDocs(collection(m1,'chartes_acceptees'))); await ok(getDocs(collection(adm,'chartes_acceptees')));}],
['charte : un accord par changement de mot de passe, le membre relit les siens',async()=>{const a={uid:'m1',version:2,luEtCompris:true,decideSeul:true,accepteLe:serverTimestamp()}; await ok(setDoc(doc(m1,'chartes_acceptees/m1_2_1700000000000'),a)); await non(setDoc(doc(m1,'chartes_acceptees/m1_2_x'),a)); await non(setDoc(doc(m1,'chartes_acceptees/m1_1_17'),a)); await non(deleteDoc(doc(m1,'chartes_acceptees/m1_2_1700000000000'))); await ok(getDocs(query(collection(m1,'chartes_acceptees'),where('uid','==','m1')))); await non(getDocs(query(collection(m1,'chartes_acceptees'),where('uid','==','m2'))));}],
['compteur : +1 seulement, lecture super admin',async()=>{const r=doc(pub,'stats_vues/2026-12-26__p-index'), v={n:1,jour:'2026-12-26',cle:'p-index'}; await non(setDoc(r,{...v,n:50})); await non(setDoc(doc(pub,'stats_vues/x'),v)); await ok(setDoc(r,v)); await non(updateDoc(r,{n:9})); await ok(updateDoc(r,{n:2})); await non(getDoc(r)); await non(getDoc(doc(adm,'stats_vues/2026-12-26__p-index'))); await ok(getDocs(collection(sup,'stats_vues'))); await non(deleteDoc(r));}],
['membre supprime ses messages, son coffre, sa fiche et son budget',async()=>{for(const x of ['chats/m1/messages/a','mots_de_passe/m1','membres_fiches/m1','auryaUsers/m1','chartes_acceptees/m1_1','chartes_acceptees/m1_2']) await ok(deleteDoc(doc(m1,x)));}],
['archivage automatique : l’admin archive une fiche',()=>ok(updateDoc(doc(adm,'membres_fiches/m2'),{archived:true,archiveAuto:true,dateArchivage:'x',motifArchivage:'y'}))],
['archivage automatique : le membre ne touche pas à ses dates d’archivage',()=>non(updateDoc(doc(m1,'membres_fiches/m1'),{archiveAuto:false,dateReactivation:'x'}))],
['veille admin : date lisible par tous',async()=>{await env.withSecurityRulesDisabled(async c=>{await setDoc(doc(c.firestore(),'public/activite_admin'),{derniere:hier});}); await ok(getDoc(doc(pub,'public/activite_admin')));}],
['veille admin : l’admin note sa connexion',()=>ok(setDoc(doc(adm,'public/activite_admin'),{derniere:serverTimestamp()}))],
['veille admin : un membre ne peut pas la changer',()=>non(setDoc(doc(m1,'public/activite_admin'),{derniere:serverTimestamp()}))],
['veille admin : date choisie à la main refusée',()=>non(setDoc(doc(adm,'public/activite_admin'),{derniere:demain}))],
['veille admin : autre document public refusé',()=>non(getDoc(doc(pub,'public/autre')))],
];
let ko=0; for(const [n,f] of T){ try{ await f(); console.log('OK   ',n);}catch(e){ko++;console.log('ECHEC',n,e.message.slice(0,120));} }
console.log(ko?'GLOBAL ECHEC '+ko:'GLOBAL OK '+T.length); await env.cleanup(); process.exit(ko?1:0);
