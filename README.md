# Internals: data systems, taken apart

An interactive companion to *Designing Data-Intensive Applications* (2nd edition, Kleppmann & Riccomini).
Instead of reading about storage engines, replication and consensus, you poke at live simulations of them:
write to a log, watch a memtable flush, crash a process and replay its write-ahead log.

**Live:** https://jaswantsinghh.github.io/ddia-course/

This is an independent, unofficial study companion. It follows the book's chapter structure and concepts;
all explanations, simulations and visuals are original. It is not affiliated with the authors or O'Reilly.
Read the book. It's excellent.

## Run locally

```sh
npm install
npm run dev
```

Stack: Vite, React, framer-motion, zustand. No 3D; everything is SVG, DOM and canvas.

## Layout

- `src/course.js`: course map (arcs → chapters → lessons) and lesson registry
- `src/lessons/*.js`: lesson scripts (steps: info / do / choice / done)
- `src/sim/*.js`: simulators (zustand stores)
- `src/stage/*.jsx`: the visual stage for each simulator
- `src/lesson/Lesson.jsx`: the guided lesson player

## Contributing

Chapters 2, 3 and 5 onward are open for contributors. Each lesson is a small
simulator, a stage and a step script. See [CONTRIBUTING.md](CONTRIBUTING.md) for a
walkthrough of your first lesson.

## License

Code: [MIT](LICENSE). Lesson text and images: [CC BY 4.0](LICENSE-CONTENT.md).
Neither covers the book itself, which this project does not reproduce.
