import database from "./lightDB.ts";

export type ProjectRecord = {
  id: string;
  name: string;
  path: string;
};

export type ThreadRecord = {
  id: string;
  project_id: string;
  name: string;
  created_at: number;
  updated_at: number;
};

export type ThreadListRecord = {
  id: string;
  project_id: string;
  name: string;
  created_at: number;
  project_name: string;
  project_path: string;
  model: string | null;
  /** 0 or 1; SQLite has no boolean type. */
  settled: number;
};

export type MessageRecord = {
  id: string;
  thread_id: string;
  text: string;
  model: string;
  thinking_level: string | null;
  role: string | null;
  SEQ: number;
};

const createProjectStatement = database.prepare(`
    INSERT INTO projects (id, project_name, path)
    VALUES (?, ?, ?)
    RETURNING id, project_name as name, path
`);

const createThread = database.prepare(`
  INSERT INTO threads (id, project_id, name, type, created_at, updated_at)
  VALUES (?, ?, ?, ?, ?, ?)
  RETURNING id, name
`);

// Every thread across projects, with its project and the model of its latest message
const getAllThreads = database.prepare(
  `SELECT threads.id,
          threads.project_id,
          threads.name,
          threads.created_at,
          threads.settled,
          projects.project_name AS project_name,
          projects.path AS project_path,
          (SELECT messages.model
           FROM messages
           WHERE messages.thread_id = threads.id
           ORDER BY messages.SEQ DESC, messages.rowid DESC
           LIMIT 1) AS model
   FROM threads
   INNER JOIN projects ON projects.id = threads.project_id
   ORDER BY threads.created_at DESC, threads.rowid DESC`,
);

const getThreadByIDStatement = database.prepare(
  `SELECT *
   FROM threads
   WHERE id = ?`,
);

const renameThread = database.prepare(
  `UPDATE threads SET name = ? WHERE id = ? RETURNING id, name`,
);

const updateThreadType = database.prepare(
  `UPDATE threads SET type = ? WHERE id = ? RETURNING id`,
);

const setThreadSettledStatement = database.prepare(
  `UPDATE threads SET settled = ? WHERE id = ?`,
);

const deleteThreadRow = database.prepare(`
  DELETE FROM threads
  WHERE id = ?
`);

const deleteThreadMessages = database.prepare(`
  DELETE FROM messages
  WHERE thread_id = ?
`);


const getMessagesFromThread = database.prepare(`
  SELECT *
  FROM messages
  WHERE thread_id = ?
  ORDER BY SEQ ASC, rowid ASC
`);

const getNextMessageSequence = database.prepare(`
  SELECT COALESCE(MAX(SEQ), 0) + 1 AS sequence
  FROM messages
  WHERE thread_id = ?
`);

const getProjects = database.prepare(`
    SELECT id, project_name as name, path
    FROM projects
`)


const getProjectByThreadIDStatement = database.prepare(`
    SELECT projects.id, projects.project_name as name, projects.path
    FROM threads
    INNER JOIN projects ON projects.id = threads.project_id
    WHERE threads.id = ?
`);

// A message by its id, so a resent prompt reuses the row its first attempt saved
const getMessageByIDStatement = database.prepare(`
  SELECT *
  FROM messages
  WHERE id = ?
`);

const updateMessageModelStatement = database.prepare(`
  UPDATE messages SET model = ?, thinking_level = ? WHERE id = ?
`);

const storeMessage = database.prepare(`
  INSERT INTO messages (id, thread_id, text, model, thinking_level, role, SEQ)
  VALUES (?, ?, ?, ?, ?, ?, ?)
  RETURNING text, model, thinking_level
`);

export function createProject(input: {
  id: string;
  name: string;
  path: string;
}) {
  return createProjectStatement.get(
    input.id,
    input.name,
    input.path,
  ) as ProjectRecord;
}

export function getProjectByThreadID(threadID: string) {
  return getProjectByThreadIDStatement.get(threadID) as
    | ProjectRecord
    | undefined;
}

export function getThreadByID(threadID: string) {
  return getThreadByIDStatement.get(threadID) as ThreadRecord | undefined;
}

export function loadMessagesFromThread(threadID: string) {
  return getMessagesFromThread.all(threadID) as MessageRecord[];
}

export function getMessageByID(messageID: string) {
  return getMessageByIDStatement.get(messageID) as MessageRecord | undefined;
}

export function updateMessageModel(
  messageID: string,
  model: string,
  thinkingLevel: string | null,
) {
  updateMessageModelStatement.run(model, thinkingLevel, messageID);
}

/** Settled chats are kept, but listed apart from the active ones. */
export function setThreadSettled(threadID: string, settled: boolean) {
  setThreadSettledStatement.run(settled ? 1 : 0, threadID);
}

/**
 * Deletes a thread and all of its messages together. The schema has no
 * cascading foreign key, so both deletes run in one transaction: either the
 * whole chat goes or nothing does.
 */
export function deleteThread(threadID: string) {
  database.exec("BEGIN");
  try {
    deleteThreadMessages.run(threadID);
    deleteThreadRow.run(threadID);
    database.exec("COMMIT");
  } catch (error) {
    database.exec("ROLLBACK");
    throw error;
  }
}

export function nextMessageSequence(threadID: string) {
  const result = getNextMessageSequence.get(threadID) as {
    sequence: number;
  };

  return result.sequence;
}

export {
  getProjects,
  createThread,
  getAllThreads,
  updateThreadType,
  storeMessage,
  renameThread,
}
