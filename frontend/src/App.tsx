import { useState } from "react";
import "./App.css";
import { Versions } from "@/components/versions";

function App() {
  // A direct link to an app should show it straight away rather than waiting for Start.
  const [started, setStarted] = useState(() => window.location.hash.startsWith("#app-"));

  if (!started) {
    return (
      <main className="start">
        <button type="button" className="start-button" onClick={() => setStarted(true)}>
          Start
        </button>
      </main>
    );
  }

  return (
    <>
      <Versions appName="connect-go-example" />
      <Versions appName="connect-go-example-2" />
    </>
  );
}

export default App;
