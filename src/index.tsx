import { Hono } from 'hono'
import { renderer } from './renderer'

const app = new Hono()

app.use(renderer)

app.get('/', (c) => {
  return c.render(
    <main id="game-page">
      <header id="game-header">
        <h1>Cardinal Nest</h1>
        <div id="hud" aria-live="polite">
          <span id="hud-phase">Phase 1: Build the nest</span>
          <span id="hud-nest">Twigs: 0/8</span>
          <span id="hud-carry">Carrying: nothing</span>
          <span id="hud-lives" aria-label="lives">♥♥♥</span>
          <span id="hud-score">0</span>
          <span id="hud-best-wrap">Best <span id="hud-best">0</span></span>
        </div>
      </header>

      <div id="stage">
        <canvas id="game" width="960" height="600" aria-label="Cardinal Nest game area"></canvas>

        <section id="start-screen" class="overlay" aria-labelledby="start-title">
          <div class="panel">
            <h2 id="start-title">Cardinal Nest</h2>
            <p>You are a red cardinal. Build a nest, lay eggs, and feed the chicks until they fledge. Keep eagles and snakes away from the nest.</p>
            <ul class="howto">
              <li><strong>Move:</strong> arrow keys / WASD, or drag with the mouse or finger</li>
              <li><strong>Pick up / drop:</strong> fly into a twig or bug, then into the nest</li>
              <li><strong>Peck predators:</strong> Space, right-click, or the Peck button. Eagles and snakes are scared off by pecks.</li>
              <li><strong>Pause:</strong> P or Esc</li>
            </ul>
            <button id="start-btn" class="btn" type="button">Start game</button>
          </div>
        </section>

        <section id="pause-screen" class="overlay hidden" aria-labelledby="pause-title">
          <div class="panel">
            <h2 id="pause-title">Paused</h2>
            <button id="resume-btn" class="btn" type="button">Resume</button>
          </div>
        </section>

        <section id="end-screen" class="overlay hidden" aria-labelledby="end-title">
          <div class="panel">
            <h2 id="end-title">The nest was lost</h2>
            <p id="end-text"></p>
            <button id="restart-btn" class="btn" type="button">Play again</button>
          </div>
        </section>
      </div>

      <footer id="controls">
        <button id="peck-btn" class="btn btn-small" type="button">Peck (Space)</button>
      </footer>

      <script src="/static/game.js"></script>
    </main>
  )
})

export default app
