"""Lots reçus en texte simple : remet les titres, puces et tableaux au format des lots 03 à 07."""
import re,sys
def normaliser(s):
    s=s.replace('\r','')
    # Variante avec « # ARTICLE JEUNESSE » : on revient au texte simple, puis traitement commun
    if re.search(r'(?m)^# ARTICLE JEUNESSE ',s):
        s=re.sub(r'(?m)^\|[\s:|-]+\|\n','',s); s=re.sub(r'(?m)^\| ?(.*?) ?\|$',r'\1',s); s=re.sub(r'(?m)^#+ ','',s)
    # Série « Mes premiers euros » : jeunesse 01 à 12 = numéros 61 à 72
    s=re.sub(r'(?m)^ARTICLE JEUNESSE (\d\d) ',lambda m:f'ARTICLE {60+int(m[1])} ',s)
    s=re.sub(r'(?m)^- Jeunesse (\d\d) : ',lambda m:f'- Article {60+int(m[1])} : ',s); s=re.sub(r'(?m)^- Généraliste (\d\d) : ',r'- Article \1 : ',s)
    if re.search(r'(?m)^# ARTICLE ',s): return s
    out=[]
    for p in re.split(r'(?m)^(?=ARTICLE \d\d )',s)[1:]:
        p=re.split(r'(?m)^FIN DU LOT',p)[0]
        p=re.sub(r'(?m)^- ([A-ZÀ-Ÿ][^:\n]{2,60}?) : ',lambda m:f'- **{m[1]} :** ',p.split('Par Hélène Laruelle')[0])+'\n*Par Hélène Laruelle*\n'+p.split('Par Hélène Laruelle',1)[1]
        t,c=p.split('\n*Par Hélène Laruelle*\n'); L=c.split('\n'); R=[]; i=0
        while i<len(L):
            l=L[i].rstrip()
            if '|' in l:
                B=[]
                while i<len(L) and '|' in L[i]: B.append([x.strip() for x in L[i].strip().split('|')]); i+=1
                n=max(map(len,B)); B=[([''] + b[1:] if len(b)==n and b[0]=='' else b) for b in B]; assert all(len(b)==n for b in B),B
                num=[all(re.search(r'\d',b[j]) for b in B[1:]) for j in range(n)]
                R+=['| '+' | '.join(B[0])+' |','|'+'|'.join('---:' if num[j] and j else '---' for j in range(n))+'|']+['| '+' | '.join(b)+' |' for b in B[1:]]; continue
            m=re.match(r'(\d)\. (.+)',l)
            prec=L[i-1].strip() if i else ''; suiv=L[i+1].strip() if i+1<len(L) else ''
            if m and prec=='' and suiv=='' and not l.endswith(('.',';')): l='### '+l
            elif re.match(r'Le défi Aurya (de la semaine|du mois)$',l) or l.startswith('Sources ') and 'belges' in l or l in('Maillage interne','Avertissement'): l='### '+l
            elif l=='Hélène — Aurya': l='**Hélène — Aurya**'
            elif re.match(r'  https?://',l): l=l.strip()
            elif l.startswith('Contrôle éditorial'): l='**'+l
            R.append(l); i+=1
        out.append('\n# '+t+'\n*Par Hélène Laruelle*\n'+'\n'.join(R))
    return '\n'.join(out)
if __name__=='__main__': open(sys.argv[2],'w').write(normaliser(open(sys.argv[1],encoding='utf-8').read()))
