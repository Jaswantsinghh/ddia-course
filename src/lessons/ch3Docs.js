// Lesson 3.1: relational vs document models, locality, normalization and many-to-many.
// Original explanations and dataset; concepts follow DDIA (2nd ed.) Chapter 3,
// "Relational Model versus Document Model".
import { useDocs } from '../sim/ch3Docs'
import Ch3DocsStage from '../stage/Ch3DocsStage'

export const docVsRelational = {
  id: 'doc-vs-relational',
  store: useDocs,
  Stage: Ch3DocsStage,
  chapter: 3,
  num: '3.1',
  title: 'Documents vs tables: one recipe site, two shapes',
  blurb: 'Store the same recipes as linked tables and as self-contained documents, then see which one each job favours.',
  minutes: 10,
  steps: [
    {
      kind: 'info',
      eyebrow: 'Two shapes',
      title: 'Same recipes, stored twice',
      body: `A **data model** is the shape you give your data before you store it. This lesson keeps one small recipe site in two shapes at once.\n\n**Left, tables.** Each kind of thing gets its own table, made of **rows**. A recipe row doesn't hold its cook or its ingredients; it holds their **ids**, short numbers that point to a row in another table. The **recipe_ingredients** table lists which ingredient goes in which recipe: **1·3** means recipe 1 uses ingredient 3.\n\n**Right, documents.** Each recipe is one self-contained **document**: a nested record (JSON here) that already contains the cook's name and the ingredient names.`,
      enter: (db) => db.reset(),
    },
    {
      kind: 'do',
      eyebrow: 'Read a whole thing',
      title: 'Open a recipe page',
      body: `A visitor opens the Shakshuka page. To show it, you need the title, the cook and every ingredient.\n\nRun it and watch both sides light up cyan. Then compare the first two meters.`,
      actions: [
        { label: 'open "Shakshuka"', run: (db) => db.load('r1') },
      ],
      goal: (s) => s.loaded,
      goalText: 'Open the recipe page',
    },
    {
      kind: 'info',
      eyebrow: 'Name it',
      title: 'Locality',
      body: `The tables answered with **10 rows from 4 tables**: the recipe, its cook, then a link row and an ingredient row for each of the 4 ingredients. Putting those back together is called a **join**.\n\nThe document answered with **1 read**, because everything the page needs is stored together. That's **locality**: data you use together, kept together.\n\nWhen your app nearly always loads a record as one whole (a recipe page, a shopping cart, a settings screen), documents fit very naturally.`,
    },
    {
      kind: 'do',
      eyebrow: 'Change a shared thing',
      title: 'Rename an ingredient',
      body: `The site editor wants every "garlic" to read **"fresh garlic"**. Five recipes use it.\n\nRun the rename and watch the amber writes on each side.`,
      actions: [
        { label: 'rename "garlic" to "fresh garlic"', run: (db) => db.rename(), once: true, accent: 'amber' },
      ],
      goal: (s) => s.renamed,
      goalText: 'Rename the ingredient',
    },
    {
      kind: 'info',
      eyebrow: 'Name it',
      title: 'Normalized vs denormalized',
      stage: {},
      enter: (db) => { if (!db.renamed) db.seed('renamed') },
      body: `The tables changed **1 row**. The documents changed **5**, because each one carried its own copy of the word. The copies are derived data again, like in lesson 1.2, and on a real site there'd be far more of them (third meter).\n\nStoring each fact once and pointing at it by id is called **normalization**. Copying the fact into every place that uses it is **denormalization**.\n\nNormalized data is easy to keep consistent, but reads need joins. Denormalized data reads fast, but every copy must be updated. Miss one, and two recipes disagree about what the ingredient is called.`,
    },
    {
      kind: 'choice',
      eyebrow: 'Check yourself',
      title: 'Which one is a natural document?',
      body: `Three kinds of data in a shop app. Which one fits the document shape best?`,
      options: [
        { t: 'The list of countries that every customer address points to', why: 'Many records share each country, and you\'d want one place to fix a name. That\'s the normalized pattern.' },
        { t: 'A customer\'s shopping cart', ok: true },
        { t: 'Which customers follow which other customers', why: 'Customers link to other customers, and you\'ll want to read those links from both ends. Copies inside documents would drift apart.' },
      ],
      explain: `A cart is read and saved as one whole, belongs to one person, and isn't shared with anyone else: perfect locality, nothing to keep in sync.`,
    },
    {
      kind: 'do',
      eyebrow: 'Ask the other way round',
      title: 'Which recipes use tomato?',
      enter: (db) => { if (!db.renamed) db.seed('renamed') },
      body: `So far every question started from a recipe. Now start from an **ingredient**: which recipes use tomato?\n\nRecipes have many ingredients and each ingredient is in many recipes. That's a **many-to-many** relationship.

Run it. The tables side jumps straight to the tomato rows using an index (more on that in a moment). Watch the documents side: rose outlines are documents opened for nothing.`,
      actions: [
        { label: 'find recipes that use tomato', run: (db) => db.query('tomato') },
      ],
      goal: (s) => s.queried,
      goalText: 'Run the search',
    },
    {
      kind: 'choice',
      eyebrow: 'Make it cheap',
      title: 'Speed up the documents',
      body: `The documents had to open all 8 recipes to find 3. On a real site with ${(200000).toLocaleString('en-US')} recipes, that's ${(200000).toLocaleString('en-US')} documents per search. What's the usual fix?`,
      options: [
        { t: 'Keep a lookup list from each ingredient to the recipes that use it (an index)', ok: true },
        { t: 'Copy each whole recipe into a separate document for every single ingredient it uses', why: 'That would answer the question, but now every recipe exists in many copies, and the rename problem gets worse.' },
        { t: 'Run it on a bigger machine', why: 'Still opens every document; it only does so faster. The work grows with the site.' },
      ],
      explain: `An **index** is a lookup structure kept next to the data that lets the database jump straight to the matches (you'll build several in Chapter 4). Most document databases can index fields inside documents, and most relational databases can now store and query JSON. The two models have been growing toward each other.`,
    },
    {
      kind: 'done',
      title: 'You stored the same data two ways.',
      body: `Neither shape wins everywhere. Documents shine when you load and save whole records; tables shine when facts are shared and you ask questions from many directions. Next: data where *everything* can link to everything.`,
      recap: [
        'A data model is the shape you give data before storing it',
        'Documents keep related data together: locality, one read',
        'Tables store each fact once (normalized) and join on read',
        'Copies (denormalized) read fast but must all be kept in sync',
        'Many-to-many questions favour tables, or documents with an index',
      ],
    },
  ],
}
