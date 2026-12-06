import React from 'react';

/* A console view that is not the transcript: usage, keys, top-up, invites,
   model pricing. Every one of them lives inside the same rail shell, so the
   page keeps one header pattern (title + note + optional actions) and one
   scrolling body. The body is the only scroll container: the rail and the
   console frame stay put, exactly like the transcript column. */
export default function ConsolePanel({ title, note, actions, centered = false, children }) {
  return (
    <div className={`chat-panel${centered ? ' is-centered' : ''}`}>
      <header className="chat-panel__head">
        <div className="chat-panel__heading">
          <h1 className="chat-panel__title">{title}</h1>
          {note ? <p className="chat-panel__note">{note}</p> : null}
        </div>
        {actions ? <div className="chat-panel__actions">{actions}</div> : null}
      </header>
      <div className="chat-panel__body">{children}</div>
    </div>
  );
}
