import { useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import "./App.css";

export default function App() {
  const [name, setName] = useState("Draupnir");
  const [message, setMessage] = useState("");

  async function greet() {
    const greetingName = name.trim();
    if (!greetingName) {
      setMessage("Enter a name first.");
      return;
    }
    try {
      setMessage(await invoke<string>("greet", { name: greetingName }));
    } catch {
      setMessage("The native bridge is available when running through Tauri.");
    }
  }

  return (
    <main className="container">
      <h1>Draupnir Desktop</h1>
      <p>A Tauri 2 shell with React and a native greeting command.</p>
      <label htmlFor="name">Name</label>
      <input
        id="name"
        value={name}
        onChange={(event) => setName(event.target.value)}
      />
      <button
        onClick={() => {
          void greet();
        }}
      >
        Call native Rust command
      </button>
      <p role="status">{message}</p>
    </main>
  );
}
