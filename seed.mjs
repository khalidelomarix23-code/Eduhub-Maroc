/* Seed de démonstration pour EduHub Maroc.
   Usage : node scripts/seed.mjs [--force]                                  */
import { randomUUID, scryptSync, randomBytes } from "node:crypto";
import { mkdirSync, writeFileSync, existsSync, copyFileSync } from "node:fs";
import path from "node:path";
import { readFileSync } from "node:fs";
import { Client } from "pg";

const force = process.argv.includes("--force");

let url = process.env.DATABASE_URL ?? "postgresql://postgres:postgres@127.0.0.1:5432/app_db";
try {
  if (!process.env.DATABASE_URL && existsSync(".env")) {
    const env = readFileSync(".env", "utf8");
    const match = env.match(/DATABASE_URL\s*=\s*"?([^"\n]+)"?/);
    if (match) url = match[1].trim();
  }
} catch {
  /* ignore */
}

const UPLOAD_DIR = path.join(process.cwd(), ".data", "uploads");
mkdirSync(UPLOAD_DIR, { recursive: true });

function hashPassword(password) {
  const salt = randomBytes(16).toString("hex");
  const derived = scryptSync(password, salt, 64).toString("hex");
  return `s1$${salt}$${derived}`;
}

function buildPdf(title, lines) {
  const esc = (s) => s.replace(/[\\()]/g, "");
  const body = [
    `BT /F1 18 Tf 50 780 Td (${esc(title)}) Tj ET`,
    ...lines.map((l, i) => `BT /F1 11 Tf 50 ${740 - i * 20} Td (${esc(l)}) Tj ET`),
  ].join("\n");
  const objects = [
    "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
    "2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n",
    "3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>\nendobj\n",
    `4 0 obj\n<< /Length ${Buffer.byteLength(body)} >>\nstream\n${body}\nendstream\nendobj\n`,
    "5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n",
  ];
  let pdf = "%PDF-1.4\n";
  const offsets = [];
  for (const o of objects) {
    offsets.push(Buffer.byteLength(pdf, "latin1"));
    pdf += o;
  }
  const xref = Buffer.byteLength(pdf, "latin1");
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const off of offsets) pdf += `${String(off).padStart(10, "0")} 00000 n \n`;
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(pdf, "latin1");
}

const USERS = [
  { email: "amina@eduhub.ma", displayName: "Amina Belkacem", avatar: "📚", levelKey: "2bac-pc", filiereKey: "all", city: "Casablanca", school: "Lycée Descartes", bio: "2BAC Sciences Physiques — je partage mes résumés de physique-chimie et mes corrections d'examens nationaux." },
  { email: "youssef@eduhub.ma", displayName: "Youssef El Amrani", avatar: "🚀", levelKey: "2bac-sma", filiereKey: "all", city: "Rabat", school: "Lycée Yaacoub El Mansour", bio: "Passionné de maths. Mes séries d'exercices sont classées du plus simple au plus difficile." },
  { email: "salma@eduhub.ma", displayName: "Salma Idrissi", avatar: "🌟", levelKey: "2bac-svt", filiereKey: "all", city: "Marrakech", school: "Lycée Ibn Toumert", bio: "SVT et biologie. Je résume chaque thème en une seule page recto-verso." },
  { email: "karim@eduhub.ma", displayName: "Karim Tazi", avatar: "🧠", levelKey: "1bac-sm", filiereKey: "all", city: "Fès", school: "Lycée Al Irfane", bio: "1BAC Sciences Maths — je publie mes devoirs surveillés corrigés." },
  { email: "hajar@eduhub.ma", displayName: "Hajar Naciri", avatar: "🦉", levelKey: "tc-scientifique", filiereKey: "all", city: "Tanger", school: "Lycée Ibn Battuta", bio: "Tronc commun scientifique. J'adore faire des fiches de révision colorées." },
  { email: "omar@eduhub.ma", displayName: "Omar Bouzidi", avatar: "🔬", levelKey: "2bac-ste", filiereKey: "all", city: "Kénitra", school: "Lycée Technique", bio: "Sciences et Technologies Électriques — schémas et exercices d'électrotechnique." },
  { email: "nada@eduhub.ma", displayName: "Nada Chafik", avatar: "💡", levelKey: "2bac-lettres", filiereKey: "all", city: "Meknès", school: "Lycée Fatima Zahra", bio: "Philosophie et lettres. Je rédige des méthodes de dissertation pas à pas." },
  { email: "ilyas@eduhub.ma", displayName: "Ilyas Kabbaj", avatar: "📐", levelKey: "2bac-gc", filiereKey: "all", city: "Agadir", school: "Lycée Al Massira", bio: "Gestion et Comptabilité — des exercices de comptabilité corrigés chaque semaine." },
  { email: "rania@eduhub.ma", displayName: "Rania Alaoui", avatar: "🌍", levelKey: "college-3", filiereKey: "all", city: "Oujda", school: "Collège Al Amal", bio: "3ème année collège : maths et français expliqués simplement." },
  { email: "mehdi@eduhub.ma", displayName: "Mehdi Rahali", avatar: "☄️", levelKey: "1bac-sesc", filiereKey: "all", city: "Salé", school: "Lycée Al Fath", bio: "Sciences Économiques — analyses de documents et corriger des examens régionaux." },
  { email: "sofia@eduhub.ma", displayName: "Sofia Benali", avatar: "🛰️", levelKey: "tc-litteraire", filiereKey: "all", city: "Tétouan", school: "Lycée Al Andalus", bio: "Tronc commun littéraire, anglais espagnol et histoire-géo." },
  { email: "anis@eduhub.ma", displayName: "Anis Lahlou", avatar: "🎓", levelKey: "2bac-sh", filiereKey: "all", city: "El Jadida", school: "Lycée Sidi Bouzid", bio: "Sciences Humaines — chronologies et cartes mentales." },
];

const RESOURCES = [
  { user: 0, title: "Résumé complet — Thème : Ondes et signaux", subject: "Physique-Chimie", levelKey: "2bac-pc", docType: "resume", description: "Tout le thème des ondes mécaniques et lumineuses en 4 pages : définitions, formules clés, schémas et pièges d'examen. Parfait pour la dernière semaine avant l'examen national.", downloads: 1842, likes: 231, days: 3 },
  { user: 0, title: "Examen national 2024 — Sciences Physiques + correction", subject: "Physique-Chimie", levelKey: "2bac-pc", docType: "examen-national", description: "L'épreuve officielle de 2024 avec la correction détaillée étape par étape, y compris le barème et les erreurs fréquentes.", downloads: 3120, likes: 402, days: 12 },
  { user: 1, title: "Série d'exercices — Limites et continuité (niveau SM A/B)", subject: "Mathématiques", levelKey: "2bac-sma", docType: "exercices", description: "40 exercices progressifs sur les limites, la continuité et les théorèmes classiques. Corrigés inclus à la fin du document.", downloads: 2210, likes: 356, days: 6 },
  { user: 1, title: "Cours — Suites numériques (version imprimable)", subject: "Mathématiques", levelKey: "2bac-smb", docType: "cours", description: "Cours complet rédigé à la main puis mis au propre : définitions, théorèmes, démonstrations et exercices types du bac.", downloads: 1490, likes: 198, days: 20 },
  { user: 2, title: "Fiche de révision — Immunologie en une page", subject: "Sciences de la Vie et de la Terre", levelKey: "2bac-svt", docType: "fiche", description: "Une page recto-verso qui résume le phénomène d'immunisation : cellules, mécanismes, schéma annoté et méthode de réponse.", downloads: 2670, likes: 388, days: 9 },
  { user: 2, title: "Corrigé détaillé — Thème génétique et biologie moléculaire", subject: "Sciences de la Vie et de la Terre", levelKey: "2bac-svt", docType: "correction", description: "Correction rédigée d'une série de 8 exercices de synthèse avec méthode de raisonnement et schémas légendés.", downloads: 1180, likes: 164, days: 30 },
  { user: 3, title: "Devoir surveillé n°3 — Dérivation (corrigé)", subject: "Mathématiques", levelKey: "1bac-sm", docType: "ds", description: "Un devoir surveillé type avec barème, corrigé rédigé et commentaires sur les erreurs les plus fréquentes en 1BAC.", downloads: 940, likes: 121, days: 15 },
  { user: 4, title: "Fiche — Électricité : lois de Kirchhoff expliquées", subject: "Physique-Chimie", levelKey: "tc-scientifique", docType: "fiche", description: "Trois exemples résolus de circuits avec mailles et nœuds, plus une méthode universelle en 5 étapes.", downloads: 1320, likes: 176, days: 22 },
  { user: 5, title: "Série d'exercices — Redressement et filtrage", subject: "Sciences de l'Ingénieur", levelKey: "2bac-ste", docType: "exercices", description: "12 exercices d'électronique avec schémas et corrigés, orientés vers l'examen national STE.", downloads: 760, likes: 98, days: 26 },
  { user: 6, title: "Méthode de dissertation philosophique (modèle complet)", subject: "Philosophie", levelKey: "2bac-lettres", docType: "cours", description: "Structure détaillée, formulations d'introduction, transitions et conclusion. Avec un exemple corrigé sur la liberté.", downloads: 2050, likes: 344, days: 8 },
  { user: 6, title: "Résumé — Les grandes thèses sur la conscience", subject: "Philosophie", levelKey: "2bac-sh", docType: "resume", description: "Un condensé clair des thèses des auteurs au programme, avec citations courtes et arguments utilisables en dissertation.", downloads: 690, likes: 88, days: 34 },
  { user: 7, title: "Exercices corrigés — Comptabilité des sociétés", subject: "Comptabilité", levelKey: "2bac-gc", docType: "exercices", description: "Journal, bilan et grand livre : 10 exercices complets corrigés avec écritures classées.", downloads: 880, likes: 104, days: 17 },
  { user: 8, title: "Exercices — Théorème de Thalès et trigonométrie (3AC)", subject: "Mathématiques", levelKey: "college-3", docType: "exercices", description: "Une série simple pour préparer l'examen régional, avec des exercices guidés puis autonomes.", downloads: 1610, likes: 205, days: 5 },
  { user: 8, title: "Résumé de français — Analyser un texte argumentatif", subject: "Français", levelKey: "college-3", docType: "resume", description: "Méthode en tableau : thèse, arguments, connecteurs logiques, exemples de réponses attendues.", downloads: 720, likes: 92, days: 40 },
  { user: 9, title: "Examen régional 2025 — Sciences Économiques + corrigé", subject: "Économie et Organisation Administrative", levelKey: "1bac-sesc", docType: "examen-regional", description: "Épreuve régionale officielle de 2025 avec corrigé structuré et rappels de cours utiles pour chaque question.", downloads: 1990, likes: 268, days: 11 },
  { user: 10, title: "Fiche de vocabulaire — Anglais : 200 mots essentiels", subject: "Anglais", levelKey: "tc-litteraire", docType: "fiche", description: "Classés par thème avec exemples de phrases et traductions, idéal pour les révisions rapides.", downloads: 1540, likes: 212, days: 19 },
  { user: 10, title: "Cours — Histoire : la Seconde Guerre mondiale", subject: "Histoire-Géographie", levelKey: "tc-litteraire", docType: "cours", description: "Chronologie complète, cartes mentales et causes conséquences, en 6 pages lisibles.", downloads: 1080, likes: 141, days: 45 },
  { user: 11, title: "Cartes mentales — Géopolitique du Maroc", subject: "Histoire-Géographie", levelKey: "2bac-sh", docType: "image", description: "Une image de mes cartes mentales annotées sur l'organisation du territoire marocain.", downloads: 610, likes: 79, days: 28 },
  { user: 0, title: "Images de cours — Expérience de Young", subject: "Physique-Chimie", levelKey: "2bac-pc", docType: "image", description: "Photos de mes notes sur les interférences lumineuses avec schémas légendés.", downloads: 480, likes: 66, days: 2 },
  { user: 1, title: "Présentation — Probabilités conditionnelles", subject: "Mathématiques", levelKey: "2bac-sma", docType: "presentation", description: "Une présentation de 14 diapositives avec arbres de probabilités et exercices interactifs.", downloads: 1230, likes: 158, days: 24 },
  { user: 3, title: "Résumé — Théorème de Pythagore et applications (1BAC)", subject: "Mathématiques", levelKey: "1bac-sm", docType: "resume", description: "Rappels, démonstrations et trois applications type bac.", downloads: 1010, likes: 132, days: 52 },
  { user: 4, title: "Série d'exercices — Chimie : dosage acido-basique", subject: "Physique-Chimie", levelKey: "tc-scientifique", docType: "exercices", description: "10 exercices de dosage avec courbes de titration et corrections détaillées.", downloads: 890, likes: 118, days: 33 },
  { user: 5, title: "Devoir surveillé — Systèmes triphasés", subject: "Sciences de l'Ingénieur", levelKey: "2bac-ste", docType: "ds", description: "Un DS complet avec schémas électriques et corrigé calculé pas à pas.", downloads: 540, likes: 71, days: 37 },
  { user: 6, title: "Résumé — Antigone de Sophocle : analyse complète", subject: "Français", levelKey: "2bac-lettres", docType: "resume", description: "Personnages, thèmes, registres et extraits clés à citer dans les dissertations.", downloads: 1470, likes: 189, days: 14 },
  { user: 7, title: "Résumé — Fiscalité et TVA (essentiel du cours)", subject: "Économie et Organisation Administrative", levelKey: "2bac-gc", docType: "resume", description: "Calculs types, cas pratiques et erreurs à éviter en examen.", downloads: 660, likes: 84, days: 47 },
  { user: 9, title: "Série d'exercices — PIB et croissance économique", subject: "Économie et Organisation Administrative", levelKey: "1bac-sesc", docType: "exercices", description: "Calculs de PIB, taux de croissance et interprétation de tableaux statistiques.", downloads: 830, likes: 109, days: 21 },
  { user: 11, title: "Fiche de révision — Éducation islamique : les valeurs", subject: "Éducation Islamique", levelKey: "2bac-sh", docType: "fiche", description: "Textes, valeurs et méthodes de réponse aux questions de synthèse.", downloads: 420, likes: 57, days: 60 },
  { user: 2, title: "Examen régional SVT 2025 + corrigé", subject: "Sciences de la Vie et de la Terre", levelKey: "1bac-se", docType: "examen-regional", description: "Épreuve régionale officielle et corrigé rédigé avec schémas de synthèse.", downloads: 1740, likes: 236, days: 7 },
];

const COMMENTS = [
  [0, 0, "Merci infiniment ! Le schéma de la page 3 m'a débloqué avant l'examen national."],
  [1, 1, "Excellente progression des exercices, le niveau est parfaitement gradué 👌"],
  [2, 0, "Est-ce que tu as aussi la correction de l'épreuve de 2023 ?"],
  [3, 2, "Ta fiche immunologie est devenue mon document de référence, merci beaucoup."],
  [4, 3, "Très clair même pour quelqu'un qui n'est pas fort en maths, bravo."],
  [5, 4, "J'ai partagé ta fiche à toute ma classe, tout le monde valide ✅"],
  [6, 6, "La méthode de dissertation est la plus claire que j'ai vue. Merci !"],
  [7, 8, "Parfait pour réviser l'examen régional, exercices bien choisis."],
  [8, 8, "Mon frère en 3AC a compris grâce à toi, merci 🙏"],
  [9, 1, "Une petite erreur page 4 sur la limite en +∞ ? Sinon excellent travail."],
  [10, 5, "Les schémas sont super lisibles, ça change tout."],
  [11, 10, "Merci, j'ai eu 17/20 grâce à ce résumé !"],
];

async function main() {
  const client = new Client({ connectionString: url });
  await client.connect();

  const existing = await client.query("select count(*)::int as c from resources");
  if (existing.rows[0].c > 0 && !force) {
    console.log(`Seed ignoré : ${existing.rows[0].c} ressources déjà présentes. Utilise --force pour réinitialiser.`);
    await client.end();
    return;
  }
  if (force) {
    await client.query("truncate table game_scores, reports, comments, favorites, likes, resources, sessions, users restart identity cascade");
  }

  const avatarImage = path.join(process.cwd(), "public", "images", "seed-notes.jpg");

  const userIds = [];
  for (const u of USERS) {
    const res = await client.query(
      `insert into users (email, password_hash, display_name, avatar, level_key, filiere_key, school, city, bio, created_at)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9, now() - interval '1 day' * $10) returning id`,
      [u.email, hashPassword("eduhub2026"), u.displayName, u.avatar, u.levelKey, u.filiereKey, u.school, u.city, u.bio, 60 + Math.round(Math.random() * 180)],
    );
    userIds.push(res.rows[0].id);
  }

  const resourceIds = [];
  for (const r of RESOURCES) {
    const isImage = r.docType === "image" && existsSync(avatarImage);
    let storageKey = null;
    let fileName = null;
    let fileType = "application/pdf";
    let fileSize = null;
    if (isImage) {
      storageKey = `${Date.now()}-${randomUUID().slice(0, 8)}-notes.jpg`;
      copyFileSync(avatarImage, path.join(UPLOAD_DIR, storageKey));
      fileName = `${r.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 40)}.jpg`;
      fileType = "image/jpeg";
      fileSize = Math.round(Math.random() * 400000) + 120000;
    } else {
      storageKey = `${Date.now()}-${randomUUID().slice(0, 8)}-cours.pdf`;
      const pdf = buildPdf(r.title, [
        "EduHub Maroc — bibliothèque scolaire collaborative",
        `Niveau : ${r.levelKey}   |   Matière : ${r.subject}`,
        "",
        r.description,
        "",
        "Contenu du document :",
        "1. Rappels de cours et définitions essentielles",
        "2. Méthodes détaillées étape par étape",
        "3. Exercices types et pièges classiques",
        "4. Corrigés rédigés et barème indicatif",
        "",
        "Document partagé gratuitement par un élève marocain.",
        "Respecte le droit d'auteur : cite la source si tu réutilises ce travail.",
      ]);
      writeFileSync(path.join(UPLOAD_DIR, storageKey), pdf);
      fileName = `${r.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 50)}.pdf`;
      fileType = "application/pdf";
      fileSize = pdf.byteLength;
    }

    const res = await client.query(
      `insert into resources
        (title, description, level_key, filiere_key, subject, doc_type, contributor_name, user_id,
         storage_key, external_url, file_name, file_type, file_size, year, downloads, views, like_count, created_at, updated_at)
       values ($1,$2,$3,'all',$4,$5,$6,$7,$8,null,$9,$10,$11,$12,$13,$14,$15,
         now() - interval '1 day' * $16, now() - interval '1 day' * $16) returning id`,
      [
        r.title,
        r.description,
        r.levelKey,
        r.subject,
        r.docType,
        USERS[r.user].displayName,
        userIds[r.user],
        storageKey,
        fileName,
        fileType,
        fileSize,
        2025 + (r.days > 300 ? 1 : 0),
        r.downloads,
        Math.round(r.downloads * 2.4),
        r.likes,
        r.days,
      ],
    );
    resourceIds.push(res.rows[0].id);
  }

  // j'aime + favoris
  for (let i = 0; i < resourceIds.length; i += 1) {
    for (let u = 0; u < userIds.length; u += 1) {
      if ((i + u) % 3 === 0) {
        await client.query("insert into likes (resource_id, user_id) values ($1,$2) on conflict do nothing", [resourceIds[i], userIds[u]]);
      }
      if ((i * 2 + u) % 7 === 0) {
        await client.query("insert into favorites (resource_id, user_id) values ($1,$2) on conflict do nothing", [resourceIds[i], userIds[u]]);
      }
    }
    await client.query("update resources set like_count = (select count(*) from likes where resource_id = $1) where id = $1", [resourceIds[i]]);
  }

  for (const [userIndex, resourceIndex, body] of COMMENTS) {
    await client.query(
      `insert into comments (resource_id, user_id, author_name, body, created_at)
       values ($1,$2,$3,$4, now() - interval '1 hour' * $5)`,
      [resourceIds[resourceIndex], userIds[userIndex], USERS[userIndex].displayName, body, 6 + Math.round(Math.random() * 500)],
    );
  }

  const SCORES = [
    [0, "Amina Belkacem", 2, "Nuit du baccalauréat", 38, 9420, 214000],
    [1, "Youssef El Amrani", 2, "Nuit du baccalauréat", 35, 8810, 196000],
    [2, "Salma Idrissi", 1, "Salle des sciences", 31, 7420, 168000],
    [3, "Karim Tazi", 1, "Salle des sciences", 28, 6890, 175000],
    [4, "Hajar Naciri", 0, "Cour de collège", 24, 5230, 132000],
    [5, "Omar Bouzidi", 0, "Cour de collège", 22, 4870, 141000],
    [6, "Nada Chafik", 0, "Cour de collège", 19, 4310, 158000],
    [7, "Ilyas Kabbaj", 2, "Nuit du baccalauréat", 12, 3180, 265000],
  ];
  for (const [, name, levelIndex, levelName, coins, score, timeMs] of SCORES) {
    await client.query(
      `insert into game_scores (player_name, level_index, level_name, coins, score, time_ms) values ($1,$2,$3,$4,$5,$6)`,
      [name, levelIndex, levelName, coins, score, timeMs],
    );
  }

  await client.query("insert into reports (resource_id, user_id, reason, details) values ($1,$2,$3,$4)", [
    resourceIds[3],
    userIds[9],
    "Contenu incorrect",
    "La question 4 semble correspondre à un autre niveau.",
  ]);

  console.log(`Seed terminé : ${userIds.length} élèves, ${resourceIds.length} ressources.`);
  await client.end();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
