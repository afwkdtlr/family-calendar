import { Survey } from "../models/Survey.js";
import { User } from "../models/User.js";

const MAX_TITLE = 80;
const MAX_DESCRIPTION = 500;
const MAX_OPTION = 80;
const DATE_TIME = /^\d{4}-\d{2}-\d{2}T([01]\d|2[0-3]):[0-5]\d$/;

function parseId(value) {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
}

function canManage(user, survey) {
  return Number(user.id) === Number(survey.authorId);
}

function canSeeResults(user, survey) {
  if (survey.status !== "CLOSED") {
    return false;
  }
  if (canManage(user, survey)) {
    return true;
  }
  return survey.visibility === "PUBLIC" && survey.isTarget;
}

function present(user, survey, { includeQuestions = false } = {}) {
  const manage = canManage(user, survey);
  const seeResults = canSeeResults(user, survey);
  const item = {
    id: survey.id,
    title: survey.title,
    description: survey.description,
    visibility: survey.visibility,
    targetMode: survey.targetMode,
    status: survey.status,
    endAt: survey.endAt,
    authorId: survey.authorId,
    authorName: survey.authorName,
    createdAt: survey.createdAt,
    responseCount: survey.responseCount,
    targetTotal: survey.targetTotal,
    answered: survey.answered,
    isTarget: survey.isTarget,
    canManage: manage,
    canAnswer: survey.isTarget && survey.status === "OPEN" && !survey.answered,
    canSeeResults: seeResults,
    canEdit: manage && survey.status === "OPEN" && survey.responseCount === 0,
  };

  if (manage && survey.targetMode === "SELECTED") {
    item.targets = survey.targets || [];
  }

  if (includeQuestions) {
    item.questions = (survey.questions || []).map((question) => ({
      id: question.id,
      body: question.body,
      myOptionId: survey.myAnswers?.[question.id] || null,
      options: question.options.map((option) => {
        const next = { id: option.id, label: option.label };
        if (seeResults) {
          next.count = option.count || 0;
          next.voters = option.voters || [];
        }
        return next;
      }),
    }));
  }

  return item;
}

function parseSurveyBody(body) {
  const title = String(body?.title || "").trim();
  if (!title) {
    return { error: "제목을 입력해 주세요." };
  }
  if (title.length > MAX_TITLE) {
    return { error: "제목이 너무 깁니다." };
  }

  const description = String(body?.description || "").trim();
  if (description.length > MAX_DESCRIPTION) {
    return { error: "설명이 너무 깁니다." };
  }

  const visibility = body?.visibility;
  if (visibility !== "PUBLIC" && visibility !== "PRIVATE") {
    return { error: "공개 또는 비공개를 선택해 주세요." };
  }

  const targetMode = body?.targetMode;
  if (targetMode !== "ALL" && targetMode !== "SELECTED") {
    return { error: "모두 또는 대상자를 선택해 주세요." };
  }

  let targetIds = [];
  if (targetMode === "SELECTED") {
    const raw = Array.isArray(body?.targetIds) ? body.targetIds : [];
    targetIds = [...new Set(raw.map((id) => Number(id)).filter((id) => Number.isInteger(id) && id > 0))];
    if (targetIds.length === 0) {
      return { error: "대상자를 한 명 이상 선택해 주세요." };
    }
    const approved = new Set(User.findApproved().map((user) => user.id));
    if (targetIds.some((id) => !approved.has(id))) {
      return { error: "승인된 가족만 대상자로 고를 수 있습니다." };
    }
  }

  let endAt = String(body?.endAt || "").trim();
  if (endAt) {
    if (!DATE_TIME.test(endAt)) {
      return { error: "종료 시간 형식이 올바르지 않습니다." };
    }
    if (endAt <= Survey.nowKey()) {
      return { error: "종료 시간은 현재보다 나중이어야 합니다." };
    }
  } else {
    endAt = null;
  }

  const rawQuestions = Array.isArray(body?.questions) ? body.questions : null;
  if (rawQuestions && rawQuestions.length !== 1) {
    return { error: "투표는 항목을 하나만 고릅니다." };
  }
  const rawOptions = Array.isArray(body?.options)
    ? body.options
    : Array.isArray(rawQuestions?.[0]?.options)
      ? rawQuestions[0].options
      : null;
  if (!rawOptions) {
    return { error: "선택지를 넣어 주세요." };
  }
  const labels = rawOptions.map((label) => String(label || "").trim());
  if (labels.length < 2 || labels.length > 8) {
    return { error: "선택지는 2개에서 8개까지 넣을 수 있습니다." };
  }
  if (labels.some((label) => !label)) {
    return { error: "선택지를 입력해 주세요." };
  }
  if (labels.some((label) => label.length > MAX_OPTION)) {
    return { error: "선택지가 너무 깁니다." };
  }
  if (new Set(labels).size !== labels.length) {
    return { error: "같은 선택지는 넣을 수 없습니다." };
  }

  return {
    title,
    description,
    visibility,
    targetMode,
    targetIds,
    endAt,
    questions: [{ body: title, options: labels }],
  };
}

function loadOwned(req, res) {
  const id = parseId(req.params.surveyId);
  if (!id) {
    res.status(404).json({ message: "투표를 찾을 수 없습니다." });
    return null;
  }
  const survey = Survey.findForUser(id, req.user.id);
  if (!survey) {
    res.status(404).json({ message: "투표를 찾을 수 없습니다." });
    return null;
  }
  return survey;
}

export function listSurveys(req, res) {
  const surveys = Survey.listForUser(req.user.id).map((survey) => present(req.user, survey));
  return res.json({ surveys });
}

export function getSurvey(req, res) {
  const survey = loadOwned(req, res);
  if (!survey) {
    return undefined;
  }
  return res.json({ survey: present(req.user, survey, { includeQuestions: true }) });
}

export function createSurvey(req, res) {
  const parsed = parseSurveyBody(req.body);
  if (parsed.error) {
    return res.status(400).json({ message: parsed.error });
  }
  const id = Survey.create({ authorId: req.user.id, ...parsed });
  const survey = Survey.findForUser(id, req.user.id);
  return res.status(201).json({ survey: present(req.user, survey, { includeQuestions: true }) });
}

export function updateSurvey(req, res) {
  const survey = loadOwned(req, res);
  if (!survey) {
    return undefined;
  }
  if (!canManage(req.user, survey)) {
    return res.status(403).json({ message: "이 투표를 고칠 수 없습니다." });
  }
  if (survey.status !== "OPEN" || survey.responseCount > 0) {
    return res.status(400).json({ message: "투표가 있거나 종료된 투표는 고칠 수 없습니다." });
  }
  const parsed = parseSurveyBody(req.body);
  if (parsed.error) {
    return res.status(400).json({ message: parsed.error });
  }
  Survey.update(survey.id, parsed);
  const next = Survey.findForUser(survey.id, req.user.id);
  return res.json({ survey: present(req.user, next, { includeQuestions: true }) });
}

export function closeSurvey(req, res) {
  const survey = loadOwned(req, res);
  if (!survey) {
    return undefined;
  }
  if (!canManage(req.user, survey)) {
    return res.status(403).json({ message: "이 투표를 종료할 수 없습니다." });
  }
  if (survey.status === "CLOSED") {
    return res.status(400).json({ message: "이미 종료된 투표입니다." });
  }
  Survey.close(survey.id);
  const next = Survey.findForUser(survey.id, req.user.id);
  return res.json({ survey: present(req.user, next, { includeQuestions: true }) });
}

export function deleteSurvey(req, res) {
  const survey = loadOwned(req, res);
  if (!survey) {
    return undefined;
  }
  if (!canManage(req.user, survey)) {
    return res.status(403).json({ message: "이 투표를 지울 수 없습니다." });
  }
  Survey.delete(survey.id);
  return res.json({ ok: true });
}

export function respondSurvey(req, res) {
  const survey = loadOwned(req, res);
  if (!survey) {
    return undefined;
  }
  if (!survey.isTarget) {
    return res.status(403).json({ message: "이 투표의 대상자가 아닙니다." });
  }
  if (survey.status !== "OPEN") {
    return res.status(400).json({ message: "종료된 투표에는 고를 수 없습니다." });
  }
  if (survey.answered) {
    return res.status(400).json({ message: "이미 투표해서 바꿀 수 없습니다." });
  }

  const raw = Array.isArray(req.body?.answers) ? req.body.answers : [];
  const optionByQuestion = new Map();
  survey.questions.forEach((question) => {
    optionByQuestion.set(
      question.id,
      new Set(question.options.map((option) => option.id))
    );
  });

  if (raw.length !== survey.questions.length) {
    return res.status(400).json({ message: "항목을 하나 골라 주세요." });
  }

  const answers = [];
  const seen = new Set();
  for (const item of raw) {
    const questionId = Number(item?.questionId);
    const optionId = Number(item?.optionId);
    if (!optionByQuestion.has(questionId) || seen.has(questionId)) {
      return res.status(400).json({ message: "항목을 하나 골라 주세요." });
    }
    if (!optionByQuestion.get(questionId).has(optionId)) {
      return res.status(400).json({ message: "선택지가 올바르지 않습니다." });
    }
    seen.add(questionId);
    answers.push({ questionId, optionId });
  }

  Survey.saveResponse(survey.id, req.user.id, answers);
  const next = Survey.findForUser(survey.id, req.user.id);
  return res.json({ survey: present(req.user, next, { includeQuestions: true }) });
}
