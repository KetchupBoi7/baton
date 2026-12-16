import ASCIIText from './reactbits/ASCIIText.jsx';
import DecryptedText from './reactbits/DecryptedText.jsx';
import LetterGlitch from './reactbits/LetterGlitch.jsx';
import RelayTrack from './RelayTrack.jsx';
import { DOWNLOAD, RELEASES, REPO } from './links.js';

/** A heading underlined with box-drawing characters, the way a plain-text README would. */
function Heading({ id, children }) {
  return (
    <h2 id={id}>
      {children}
      <span className="underline" aria-hidden="true">{'═'.repeat(children.length)}</span>
    </h2>
  );
}

const STEPS = [
  ['Sign in once', 'Open each AI inside Baton and sign in, the same as on its website. Baton remembers you.'],
  ['Chat in one window', 'Type in Baton. It sends your message to the AI at the top of your list and shows the answer.'],
  ['Hit a limit', "When that AI says you're out of messages, Baton counts down five seconds. Press Cancel to stay."],
  ['Carry on', 'The next AI gets the conversation so far, answers your message, and the chat keeps going.'],
];

const PROVIDERS = [
  ['ChatGPT', 'works'],
  ['Claude', 'works'],
  ['Gemini', 'planned'],
  ['DeepSeek', 'planned'],
  ['Le Chat', 'planned'],
  ['Copilot', 'planned'],
  ['Perplexity', 'planned'],
  ['Grok', 'planned'],
];

export default function App() {
  return (
    <>
      <header className="hero">
        <div className="hero-bg" aria-hidden="true">
          <LetterGlitch
            baseColor="#ffffff"
            glitchColors={['#ffffff', '#8c8c8c', '#3a3a3a']}
            backgroundColor="#000000"
            baseOpacity={0.09}
            glitchAmount={0.35}
            centerFade={0.85}
            edgeFade={0.2}
            fontSize={13}
            speed={0.6}
            clickEffect="none"
          />
        </div>
        <div className="hero-inner">
          <div className="wordmark">
            <ASCIIText
              text="BATON"
              colors={['#ffffff']}
              textColor="#ffffff"
              chroma={0}
              hueShift={0}
              asciiFontSize={6}
              textScale={1.45}
              waves={0.6}
              tilt={0.6}
              scramble={0.5}
            />
            <h1 className="sr-only">Baton</h1>
          </div>
          <p className="tagline">
            <DecryptedText
              text="One chat window for every free AI you're signed in to. When one runs out, the next picks up where it left off."
              animateOn="view"
              sequential
              revealDirection="start"
              speed={18}
              characters="░▒▓█▬━#@%*+=-:."
              encryptedClassName="scrambled"
            />
          </p>
          <div className="actions">
            <a className="btn primary" href={DOWNLOAD}>Download for Windows</a>
            <a className="btn" href={REPO}>View the source</a>
          </div>
          <p className="fine">Free. Windows 10 and 11, about 120 MB. No API keys, no account with us.</p>
        </div>
      </header>

      <main>
        <section aria-labelledby="demo">
          <Heading id="demo">What a handoff looks like</Heading>
          <RelayTrack />
        </section>

        <section aria-labelledby="how">
          <Heading id="how">How it works</Heading>
          <ol className="steps">
            {STEPS.map(([title, body], i) => (
              <li key={title}>
                <span className="num" aria-hidden="true">{`[${i + 1}]`}</span>
                <div>
                  <h3>{title}</h3>
                  <p>{body}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        <section aria-labelledby="facts">
          <Heading id="facts">Straight answers</Heading>
          <div className="facts">
            <div>
              <h3>Baton does</h3>
              <ul className="plus">
                <li>use the free plans you already have on each AI's website</li>
                <li>keep your chats in one file on your own computer</li>
                <li>tell you which AI wrote each answer</li>
                <li>finish an answer that got cut off halfway</li>
              </ul>
            </div>
            <div>
              <h3>Baton doesn't</h3>
              <ul className="minus">
                <li>need API keys, or an account with us</li>
                <li>send your chats anywhere except the AI sites themselves</li>
                <li>sign in for you, solve CAPTCHAs or get around a limit</li>
                <li>carry images or files over to the next AI</li>
              </ul>
            </div>
          </div>
        </section>

        <section aria-labelledby="ais">
          <Heading id="ais">Which AIs</Heading>
          <pre className="table" role="table" aria-label="Supported AIs">
            {PROVIDERS.map(([name, state]) => (
              <span key={name} role="row" className={state === 'works' ? 'row ok' : 'row'}>
                <span role="cell">{name.padEnd(14, '.')}</span>
                <span role="cell">{state === 'works' ? ' works' : ' planned'}</span>
                {'\n'}
              </span>
            ))}
          </pre>
        </section>

        <section aria-labelledby="install">
          <Heading id="install">Before you install</Heading>
          <ul className="notes">
            <li>
              Windows may show <q>Windows protected your PC</q>, because Baton isn't code-signed yet. Choose
              More info, then Run anyway.
            </li>
            <li>
              Sign in to each AI with your email. Google often blocks <q>Sign in with Google</q> inside
              desktop apps, and Baton doesn't try to get around that.
            </li>
            <li>
              This is an early version. If an AI changes its website, Baton marks it as broken and skips it
              until an update fixes it.
            </li>
            <li>
              Baton automates websites you're signed in to, which their terms of use may not allow. Use it
              for your own chats, at your own risk.
            </li>
          </ul>
          <div className="actions">
            <a className="btn primary" href={DOWNLOAD}>Download for Windows</a>
            <a className="btn" href={RELEASES}>All versions</a>
          </div>
        </section>
      </main>

      <footer>
        <p>
          Baton is made by <a href="https://github.com/KetchupBoi7">KetchupBoi7</a>. Source code on{' '}
          <a href={REPO}>GitHub</a>.
        </p>
        <p>
          Animated text effects from <a href="https://reactbits.dev">React Bits</a> by David Haz, used under its{' '}
          <a href={`${REPO}/blob/main/site/src/reactbits/LICENSE.md`}>MIT + Commons Clause license</a>.
        </p>
      </footer>
    </>
  );
}
