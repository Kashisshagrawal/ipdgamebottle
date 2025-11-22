import MessageInBottle from "./components/MessageInBottle";

export default function App() {
  return (
    <div className="app">
      <div className="container">
        <header className="header">
          <h1 className="title">🧪 CodeQuest: Message in a Bottle</h1>
          <p className="subtitle">
            Mission: Read the provided input using <code>Scanner</code> + <code>nextLine()</code> and print it.
            Provided input (stdin) is <strong>hello ocean</strong>.
          </p>
        </header>

        <MessageInBottle awardXp={50} />
      </div>
    </div>
  );
}
