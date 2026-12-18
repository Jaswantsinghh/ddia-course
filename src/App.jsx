import { useState } from 'react'
import { motion } from 'framer-motion'
import BlueprintBG from './stage/BlueprintBG'
import Home from './home/Home'
import Lesson from './lesson/Lesson'
import { LESSONS, ORDER } from './course'

const nextOf = (id) => ORDER[ORDER.indexOf(id) + 1]

export default function App() {
  const [lessonId, setLessonId] = useState(() => new URLSearchParams(location.search).get('lesson'))
  const open = (id) => { setLessonId(id); history.replaceState(null, '', id ? `?lesson=${id}` : location.pathname) }
  const lesson = lessonId && LESSONS[lessonId]
  return (
    <>
      <BlueprintBG paused={!!lesson} />
      <div className="app">
        {/* Enter-only fade: waiting for an exit animation could leave the screen blank
            when the page below is still animating (the home page's live log). */}
        <motion.div key={lesson ? lesson.id : 'home'} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.35 }}>
          {lesson ? <Lesson lesson={lesson} onExit={() => open(null)} onNext={nextOf(lesson.id) && (() => open(nextOf(lesson.id)))} nextTitle={nextOf(lesson.id) && LESSONS[nextOf(lesson.id)].title} /> : <Home onOpen={open} />}
        </motion.div>
      </div>
    </>
  )
}
