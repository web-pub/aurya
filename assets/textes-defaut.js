/* Projet : Aurya. Textes par défaut, modifiables ensuite dans l'onglet « Contenu du site ». */
const DEFAULT_ROI = `En utilisant Aurya, vous acceptez le présent règlement d'ordre intérieur.

1. Aurya est un outil personnel de suivi budgétaire. Les données que vous encodez (revenus, dépenses, projets d'épargne) restent votre propriété et vous sont strictement personnelles.

2. Si vous indiquez avoir des enfants (année de naissance, niveau d'étude), vous le faites en tant que représentant légal, dans le seul but de personnaliser votre budget. Ces données bénéficient de la même confidentialité que le reste de votre profil.

3. Hélène ne voit vos revenus, vos dépenses et vos projets que si vous l'y autorisez dans votre profil. Vous pouvez retirer cette autorisation à tout moment. Sans elle, Hélène voit seulement votre prénom, votre e-mail, votre dernière connexion, les messages que vous lui écrivez et si votre budget prévu est en plus ou en moins, sans aucun montant. Cette dernière information lui sert à vous proposer son aide ; vous pouvez la masquer dans votre profil.

4. Les conseils d'Hélène, par le chat, en rendez-vous ou sur la page Conseils, suivent la charte du membre. Un conseil est un avis, pas une vérité absolue. Il ne remplace pas l'avis d'un professionnel agréé. Hélène Laruelle n'exerce pas la profession réglementée d'expert-comptable ni de conseiller en placements.

5. Vous restez responsable de vos décisions financières. La charte du membre précise les limites de la responsabilité d'Hélène Laruelle.

6. Pour la sécurité de vos données, votre mot de passe change chaque trimestre (1er janvier, 1er avril, 1er juillet, 1er octobre).

7. Vous pouvez supprimer votre compte et vos données vous-même, depuis votre profil. Après 3 mois sans connexion, votre compte est archivé : rien n'est effacé. Après 1 an sans connexion, il est supprimé, avec vos données (RGPD). Tant que vous vous connectez, vos données restent.

8. Hélène se réserve le droit de suspendre un accès en cas d'usage abusif du service.`;

/* Texte de départ de la charte. Les versions publiées sont gardées dans Firestore (charte_versions). */
const DEFAULT_CHARTE = `Pourquoi cette charte ?
Elle explique ce qu'est un conseil sur Aurya. Un conseil est un avis donné de bonne foi, pour vous aider à réfléchir. Ce n'est ni une vérité absolue, ni une obligation, ni la seule bonne solution.

1. Ce qu'est un conseil
Hélène partage son expérience et des repères généraux pour gérer un budget. Le conseil s'appuie sur ce que vous lui dites et sur ce qu'elle sait ce jour-là.

2. Ses limites
Un conseil peut être incomplet, ne pas convenir à votre situation ou contenir une erreur. Il peut aussi vieillir : les lois, les prix, les taux et les aides changent. Une autre personne compétente peut avoir un avis différent.

3. Les exemples et les calculs
Les montants, les pourcentages et les exemples servent de repères. Les résultats dépendent de ce que vous encodez. Un oubli ou une erreur les modifie.

4. Votre place
Vous connaissez votre vie mieux que personne. Posez des questions, demandez un autre avis, prenez votre temps. Vous pouvez ne pas suivre un conseil, sans devoir vous justifier.

5. Vos décisions
Vous décidez seul de l'usage de votre argent. Avant un choix important (crédit, contrat, achat immobilier, placement), vérifiez les informations auprès de l'organisme concerné.

6. Ce qu'Hélène ne fait pas
Elle ne donne pas de conseil personnalisé en placement, en crédit, en fiscalité ou en droit. Elle ne fait pas de médiation de dettes. Pour cela, adressez-vous à un professionnel agréé, au CPAS ou à un service de médiation de dettes.

7. Son engagement
Hélène vous répond avec soin et honnêteté. Elle vous dit quand elle ne sait pas et corrige une erreur dès qu'elle la remarque. Elle ne promet pas de résultat.

8. Responsabilité
Hélène n'est pas responsable des conséquences de vos décisions. Cette limite ne s'applique pas en cas de faute grave ou intentionnelle, ni quand la loi l'interdit.

9. Si vous avez moins de 18 ans
Parlez-en à un parent ou à votre représentant légal avant toute décision importante.

10. Si la charte change
La nouvelle version vous est présentée à la connexion et vous la validez à nouveau.`;

const DEFAULT_HISTOIRE = `Aurya trouve sa racine dans le mot latin "aurum", qui signifie l'or. Depuis l'Antiquité, l'or est le symbole de la valeur durable, de la stabilité, de la richesse construite dans le temps, de la confiance et de la transmission.

Plutôt que d'utiliser une référence directe à l'argent ou à la finance, Aurya transforme cette racine en un nom plus moderne, plus humain et plus accessible : AUR, pour aurum, l'or ; YA, une sonorité douce et positive qui rend le nom plus chaleureux qu'un terme purement financier.

Aurya évoque l'art de transformer ses ressources en valeur durable.

Chez Aurya, nous pensons qu'un budget n'est pas une contrainte, mais un outil de liberté. Chaque euro gagné, économisé ou investi possède sa propre valeur. Aurya aide chacun à révéler cette valeur, à mieux comprendre ses finances et à construire sereinement ses projets. Parce qu'une bonne gestion de budget ne consiste pas seulement à compter son argent : elle consiste à créer de la liberté pour demain.

Comme souvent, il y a aussi un niveau de lecture caché : AUR pour l'or, la valeur ; YA pour "il y a". On peut y lire, presque inconsciemment : "il y a de la valeur", ou "votre valeur est déjà là". C'est particulièrement juste pour un outil de budget : Aurya n'a pas la prétention de rendre riche du jour au lendemain, mais d'aider chacun à voir la valeur qu'il possède déjà, et à mieux l'utiliser.

« Aurya, révélez la valeur de chaque euro. »

Chez Aurya, nous pensons que l'éducation financière n'est pas un privilège réservé aux experts-comptables ou aux financiers. C'est une compétence essentielle de la vie quotidienne, au même titre que lire ou écrire.

Notre mission est simple : rendre la gestion du budget accessible à tous, pour que chacun puisse comprendre ses finances, reprendre le contrôle de son avenir, et avancer sereinement vers ses projets de vie. Parce que tout le monde mérite de savoir gérer son argent — pas seulement les comptables, pas seulement les financiers. Tout le monde.`;

const DEFAULT_APROPOS = `Je m'appelle Hélène Laruelle. Je suis comptable de formation, et j'accompagne au quotidien des indépendants et des entreprises dans leur gestion administrative, comptable et RH.

Depuis des années, un constat me frappe : on apprend à lire, à écrire, à compter, on apprend l'histoire, les sciences, le sport — mais personne ne nous apprend vraiment à gérer notre argent. Pourtant, contrairement à beaucoup de ces matières, tout le monde, un jour, devra établir un budget, payer ses factures, épargner pour ses projets et prendre des décisions financières importantes. Ouvrier, enseignant, indépendant, infirmier, employé ou entrepreneur : personne n'y échappe, et presque personne n'y a été préparé.

Ce n'est pas un manque d'intelligence, c'est un manque de transmission. Pour moi, certaines notions paraissent évidentes — mais j'ai vu, dans mon métier, combien de personnes n'ont jamais eu l'occasion d'apprendre les bases.

J'ai voulu mettre ma rigueur de comptable au service de quelque chose de plus accessible : Aurya. Pas pour transformer chacun en expert-comptable, mais pour donner à tous les clés pour comprendre où va son argent, reprendre le contrôle de son budget, et avancer sereinement vers ses projets de vie.

Cette page vous appartient aussi un peu : dites-moi ce que vous aimeriez y lire !`;
