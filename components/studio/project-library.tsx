"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { date, makeId, type BuildingDocument } from "../../lib/studio/document";
import { deleteLocalProject, listLocalProjects, saveLocalProject, type LocalProject } from "../../lib/studio/library";

export function ProjectLibrary({ db, current, open, deleted }: {
  db: IDBDatabase; current: string; open: (document: BuildingDocument) => void; deleted: (id: string) => void;
}) {
  const [rows, setRows] = useState<LocalProject[]>([]);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState(false);
  useEffect(() => {
    let live = true;
    listLocalProjects(db).then((projects) => { if (live) { setRows(projects); setLoading(false); } }, () => {
      if (live) { setMessage("The project library could not be read."); setLoading(false); }
    });
    return () => { live = false; };
  }, [db]);

  async function operation(action: () => Promise<void>, success: string) {
    setPending(true);
    try {
      await action();
      setRows(await listLocalProjects(db));
      setMessage(success);
    } catch { setMessage("The browser could not update the library. Your current design stays open."); }
    finally { setPending(false); }
  }

  return <section className="drafting-library" aria-label="Local project library">
    <p>Projects are stored on this device. Your browser can clear them; export project files for portable backups.</p>
    {loading && <p role="status">Loading saved projects…</p>}
    {!loading && !rows.length && <p>No saved projects yet.</p>}
    <ul>{rows.map(({ id, design, preview }) => <li key={id}>
      {preview ? <Image src={preview} alt="" width={160} height={100} unoptimized /> : <span aria-hidden="true" className="drafting-empty-preview">No plan</span>}
      <div><strong>{design.name}</strong>{id === current && <span> · Current</span>}<br />
        <time dateTime={design.updatedAt}>{new Date(design.updatedAt).toLocaleString()}</time>
        <div className="drafting-toolbar">
          <button disabled={pending || id === current} onClick={() => open(design)}>Open {design.name}</button>
          <button disabled={pending} onClick={() => void operation(async () => {
            const timestamp = date();
            await saveLocalProject(db, { ...design, id: makeId(), name: `${design.name.slice(0, 114)} copy`, createdAt: timestamp, updatedAt: timestamp }, false);
          }, "Project duplicated.")}>Duplicate {design.name}</button>
          <button disabled={pending} onClick={() => {
            if (window.confirm(`Delete the local copy of “${design.name}”?`)) void operation(async () => { await deleteLocalProject(db, id); deleted(id); }, "Project deleted.");
          }}>Delete {design.name}</button>
        </div>
      </div>
    </li>)}</ul>
    <p role="status">{message}</p>
  </section>;
}
