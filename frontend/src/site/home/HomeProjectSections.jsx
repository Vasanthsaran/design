import { useEffect, useState } from 'react'
import { prefetchProject, projectUrl } from '../projects/projectData.js'

const empty = []
const steps = [
  { title: 'Consultation', description: 'Share your requirements, budget and details about your space.' },
  { title: 'Planning and estimate', description: 'Review the proposed work, designs, materials and estimated costs.' },
  { title: 'Execution', description: 'Once we agree on the plan, our team carries out the work.' },
  { title: 'Completion and handover', description: 'Review the finished work together and complete the handover.' },
]

export function useRecentProjects(projects) {
  const [result, setResult] = useState(null)

  useEffect(() => {
    let active = true
    async function checkCovers() {
      const ready = []
      for (const project of projects) {
        if (!active || ready.length === 4) break
        if (project.published !== true || project.upcoming || !project.title?.trim() || !project.photo?.imageUrl) continue

        const image = new Image()
        const { imageUrl } = project.photo
        image.src = imageUrl
        try {
          await image.decode()
          ready.push(project)
        } catch {
          // A newly uploaded cover may be available before its thumbnail is ready.
          const original = imageUrl.replace(/^(\/api\/media\/[^?]+)\?width=(480|960)$/, '$1')
          if (original === imageUrl || !active) continue
          image.src = original
          try {
            await image.decode()
            ready.push({ ...project, photo: { ...project.photo, imageUrl: original } })
          } catch { /* An unavailable original makes the project ineligible. */ }
        }
      }
      if (active) setResult({ projects, ready })
    }
    if (projects.length) checkCovers()
    return () => { active = false }
  }, [projects])

  return result?.projects === projects ? result.ready : empty
}

export function RecentWork({ projects }) {
  if (!projects.length) return null

  return (
    <section className="home-project-section" aria-labelledby="recent-work-heading">
      <div className="home-project-frame home-work-heading">
        <h2 id="recent-work-heading">Recent Work</h2>
        <a href="/projects.html">View all projects →</a>
      </div>
      <div className="home-project-frame home-work-grid">
        {projects.map(({ id, slug, title, photo, category }) => <article key={id}>
          <a href={projectUrl(slug)} onFocus={prefetchProject} onPointerEnter={prefetchProject}>
            <img src={photo.imageUrl} alt={photo.alt ?? ''} />
            <h3>{title}</h3>
            {category && <p>{category}</p>}
          </a>
        </article>)}
      </div>
    </section>
  )
}

export function ProjectProcess() {
  return (
    <section className="home-project-section" aria-labelledby="project-process-heading">
      <div className="home-project-frame">
        <h2 id="project-process-heading">How a Project Runs</h2>
        <ol className="home-process-steps" role="list">
          {steps.map(({ title, description }, index) => (
            <li key={title}>
              <div className="home-process-marker" aria-hidden="true"><span>{index + 1}</span></div>
              <div>
                <h3>{title}</h3>
                <p>{description}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}
