import { useState } from "react";
import "./App.css";

export default function App() {
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  return (
    <main>
      <h1>Draupnir Extension</h1>
      <p>A WXT and React browser extension starter.</p>
      <label htmlFor="title">Example post title</label>
      <input
        id="title"
        value={title}
        onChange={(event) => setTitle(event.target.value)}
      />
      <button
        onClick={() => {
          setMessage(
            title.trim()
              ? "Valid draft. Connect the API client next."
              : "Enter a title first.",
          );
        }}
      >
        Validate draft
      </button>
      <p role="status">{message}</p>
    </main>
  );
}
