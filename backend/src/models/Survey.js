import { db } from "../db/database.js";

function seoulNowKey() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date());
  const pick = (type) => parts.find((part) => part.type === type)?.value || "00";
  return `${pick("year")}-${pick("month")}-${pick("day")}T${pick("hour")}:${pick("minute")}`;
}

export function surveyNowKey() {
  return seoulNowKey();
}

function effectiveStatus(status, endAt, nowKey = seoulNowKey()) {
  if (status === "CLOSED") {
    return "CLOSED";
  }
  if (endAt && endAt <= nowKey) {
    return "CLOSED";
  }
  return "OPEN";
}

function withTransaction(work) {
  db.exec("BEGIN IMMEDIATE");
  try {
    const result = work();
    db.exec("COMMIT");
    return result;
  } catch (error) {
    try {
      db.exec("ROLLBACK");
    } catch {
      // 이미 롤백된 경우
    }
    throw error;
  }
}

function mapSummary(row, userId) {
  const targetMode = row.TARGET_MODE;
  const createdBy = row.CREATED_BY;
  const isTarget = targetMode === "ALL" || Number(row.IS_TARGET) === 1;
  return {
    id: row.ID,
    title: row.TITLE,
    description: row.DESCRIPTION || "",
    visibility: row.VISIBILITY,
    targetMode,
    status: effectiveStatus(row.STATUS, row.END_AT),
    endAt: row.END_AT || "",
    authorId: createdBy,
    authorName: row.AUTHOR_NAME || "",
    createdAt: row.CREATED_AT,
    updatedAt: row.UPDATED_AT,
    responseCount: Number(row.RESPONSE_COUNT || 0),
    targetTotal: Number(row.TARGET_TOTAL || 0),
    answered: Number(row.ANSWERED) === 1,
    isTarget,
    isMine: Number(createdBy) === Number(userId),
  };
}

const LIST_SQL = `
  SELECT s.ID, s.TITLE, s.DESCRIPTION, s.VISIBILITY, s.TARGET_MODE, s.STATUS, s.END_AT,
         s.CREATED_BY, s.CREATED_AT, s.UPDATED_AT,
         u.NAME AS AUTHOR_NAME,
         (SELECT COUNT(*) FROM SURVEY_RESPONSES r WHERE r.SURVEY_ID = s.ID) AS RESPONSE_COUNT,
         CASE
           WHEN s.TARGET_MODE = 'ALL' THEN (SELECT COUNT(*) FROM USERS au WHERE au.STATUS = 'APPROVED')
           ELSE (SELECT COUNT(*) FROM SURVEY_TARGETS t WHERE t.SURVEY_ID = s.ID)
         END AS TARGET_TOTAL,
         EXISTS (
           SELECT 1 FROM SURVEY_RESPONSES r WHERE r.SURVEY_ID = s.ID AND r.USER_ID = ?
         ) AS ANSWERED,
         CASE
           WHEN s.TARGET_MODE = 'ALL' THEN 1
           WHEN EXISTS (
             SELECT 1 FROM SURVEY_TARGETS t WHERE t.SURVEY_ID = s.ID AND t.USER_ID = ?
           ) THEN 1
           ELSE 0
         END AS IS_TARGET
  FROM SURVEYS s
  JOIN USERS u ON u.ID = s.CREATED_BY
  WHERE (
    s.CREATED_BY = ?
    OR s.TARGET_MODE = 'ALL'
    OR EXISTS (
      SELECT 1 FROM SURVEY_TARGETS t WHERE t.SURVEY_ID = s.ID AND t.USER_ID = ?
    )
  )
`;

function insertQuestions(surveyId, questions) {
  const insertQuestion = db.prepare(
    `INSERT INTO SURVEY_QUESTIONS (SURVEY_ID, SORT_ORDER, BODY) VALUES (?, ?, ?)`
  );
  const insertOption = db.prepare(
    `INSERT INTO SURVEY_OPTIONS (QUESTION_ID, SORT_ORDER, LABEL) VALUES (?, ?, ?)`
  );
  questions.forEach((question, questionIndex) => {
    const result = insertQuestion.run(surveyId, questionIndex, question.body);
    const questionId = Number(result.lastInsertRowid);
    question.options.forEach((label, optionIndex) => {
      insertOption.run(questionId, optionIndex, label);
    });
  });
}

function replaceTargets(surveyId, targetIds) {
  db.prepare("DELETE FROM SURVEY_TARGETS WHERE SURVEY_ID = ?").run(surveyId);
  const insert = db.prepare("INSERT INTO SURVEY_TARGETS (SURVEY_ID, USER_ID) VALUES (?, ?)");
  targetIds.forEach((userId) => insert.run(surveyId, userId));
}

function loadQuestions(surveyId, { withResults }) {
  const questions = db
    .prepare(
      `SELECT ID, BODY, SORT_ORDER FROM SURVEY_QUESTIONS WHERE SURVEY_ID = ? ORDER BY SORT_ORDER, ID`
    )
    .all(surveyId);
  const options = db
    .prepare(
      `SELECT o.ID, o.QUESTION_ID, o.LABEL, o.SORT_ORDER
       FROM SURVEY_OPTIONS o
       JOIN SURVEY_QUESTIONS q ON q.ID = o.QUESTION_ID
       WHERE q.SURVEY_ID = ?
       ORDER BY o.SORT_ORDER, o.ID`
    )
    .all(surveyId);

  const votersByOption = new Map();
  if (withResults) {
    const rows = db
      .prepare(
        `SELECT a.OPTION_ID, u.ID AS USER_ID, u.NAME
         FROM SURVEY_ANSWERS a
         JOIN SURVEY_RESPONSES r ON r.ID = a.RESPONSE_ID
         JOIN USERS u ON u.ID = r.USER_ID
         WHERE r.SURVEY_ID = ?
         ORDER BY u.NAME`
      )
      .all(surveyId);
    rows.forEach((row) => {
      const list = votersByOption.get(row.OPTION_ID) || [];
      list.push({ id: row.USER_ID, name: row.NAME });
      votersByOption.set(row.OPTION_ID, list);
    });
  }

  return questions.map((question) => ({
    id: question.ID,
    body: question.BODY,
    options: options
      .filter((option) => option.QUESTION_ID === question.ID)
      .map((option) => {
        const voters = votersByOption.get(option.ID) || [];
        const item = { id: option.ID, label: option.LABEL };
        if (withResults) {
          item.count = voters.length;
          item.voters = voters;
        }
        return item;
      }),
  }));
}

function loadMyAnswers(surveyId, userId) {
  const rows = db
    .prepare(
      `SELECT a.QUESTION_ID, a.OPTION_ID
       FROM SURVEY_ANSWERS a
       JOIN SURVEY_RESPONSES r ON r.ID = a.RESPONSE_ID
       WHERE r.SURVEY_ID = ? AND r.USER_ID = ?`
    )
    .all(surveyId, userId);
  const answers = {};
  rows.forEach((row) => {
    answers[row.QUESTION_ID] = row.OPTION_ID;
  });
  return answers;
}

function loadTargets(surveyId) {
  return db
    .prepare(
      `SELECT u.ID, u.NAME
       FROM SURVEY_TARGETS t
       JOIN USERS u ON u.ID = t.USER_ID
       WHERE t.SURVEY_ID = ?
       ORDER BY u.NAME`
    )
    .all(surveyId)
    .map((row) => ({ id: row.ID, name: row.NAME }));
}

export const Survey = {
  nowKey: surveyNowKey,

  listForUser(userId) {
    const id = Number(userId);
    return db
      .prepare(`${LIST_SQL} ORDER BY s.ID DESC`)
      .all(id, id, id, id)
      .map((row) => mapSummary(row, id));
  },

  findForUser(surveyId, userId) {
    const id = Number(userId);
    const row = db.prepare(`${LIST_SQL} AND s.ID = ?`).get(id, id, id, id, Number(surveyId));
    if (!row) {
      return null;
    }
    const survey = mapSummary(row, id);
    survey.questions = loadQuestions(survey.id, { withResults: true });
    survey.myAnswers = loadMyAnswers(survey.id, id);
    survey.targets = survey.targetMode === "SELECTED" ? loadTargets(survey.id) : [];
    return survey;
  },

  create({ authorId, title, description, visibility, targetMode, targetIds, endAt, questions }) {
    return withTransaction(() => {
      const now = new Date().toISOString();
      const result = db
        .prepare(
          `INSERT INTO SURVEYS (
             TITLE, DESCRIPTION, VISIBILITY, TARGET_MODE, STATUS, END_AT, CREATED_BY, CREATED_AT, UPDATED_AT
           ) VALUES (?, ?, ?, ?, 'OPEN', ?, ?, ?, ?)`
        )
        .run(title, description, visibility, targetMode, endAt, Number(authorId), now, now);
      const surveyId = Number(result.lastInsertRowid);
      if (targetMode === "SELECTED") {
        replaceTargets(surveyId, targetIds);
      }
      insertQuestions(surveyId, questions);
      return surveyId;
    });
  },

  update(surveyId, { title, description, visibility, targetMode, targetIds, endAt, questions }) {
    return withTransaction(() => {
      const now = new Date().toISOString();
      db.prepare(
        `UPDATE SURVEYS
         SET TITLE = ?, DESCRIPTION = ?, VISIBILITY = ?, TARGET_MODE = ?, END_AT = ?, UPDATED_AT = ?
         WHERE ID = ?`
      ).run(title, description, visibility, targetMode, endAt, now, Number(surveyId));
      replaceTargets(surveyId, targetMode === "SELECTED" ? targetIds : []);
      db.prepare("DELETE FROM SURVEY_QUESTIONS WHERE SURVEY_ID = ?").run(Number(surveyId));
      insertQuestions(Number(surveyId), questions);
      return Number(surveyId);
    });
  },

  close(surveyId) {
    const now = new Date().toISOString();
    db.prepare("UPDATE SURVEYS SET STATUS = 'CLOSED', UPDATED_AT = ? WHERE ID = ?").run(
      now,
      Number(surveyId)
    );
  },

  delete(surveyId) {
    db.prepare("DELETE FROM SURVEYS WHERE ID = ?").run(Number(surveyId));
  },

  saveResponse(surveyId, userId, answers) {
    return withTransaction(() => {
      const now = new Date().toISOString();
      const existing = db
        .prepare("SELECT ID FROM SURVEY_RESPONSES WHERE SURVEY_ID = ? AND USER_ID = ?")
        .get(Number(surveyId), Number(userId));
      let responseId;
      if (existing) {
        responseId = existing.ID;
        db.prepare("UPDATE SURVEY_RESPONSES SET UPDATED_AT = ? WHERE ID = ?").run(now, responseId);
        db.prepare("DELETE FROM SURVEY_ANSWERS WHERE RESPONSE_ID = ?").run(responseId);
      } else {
        const result = db
          .prepare(
            `INSERT INTO SURVEY_RESPONSES (SURVEY_ID, USER_ID, CREATED_AT, UPDATED_AT)
             VALUES (?, ?, ?, ?)`
          )
          .run(Number(surveyId), Number(userId), now, now);
        responseId = Number(result.lastInsertRowid);
      }
      const insert = db.prepare(
        `INSERT INTO SURVEY_ANSWERS (RESPONSE_ID, QUESTION_ID, OPTION_ID) VALUES (?, ?, ?)`
      );
      answers.forEach((answer) => insert.run(responseId, answer.questionId, answer.optionId));
    });
  },
};
