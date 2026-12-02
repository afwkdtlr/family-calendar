import { useEffect, useState } from "react";
import { useMatch, useNavigate, useParams } from "react-router-dom";
import { apiRequest } from "../api/client.js";
import { BottomNav } from "../components/BottomNav.jsx";
import { DatePickerSheet, TimePickerSheet, formatShortDate } from "../components/DateTimePickers.jsx";
import { PullToRefresh } from "../components/PullToRefresh.jsx";
import { useAlert } from "../context/AlertContext.jsx";
import { useAuth } from "../context/AuthContext.jsx";

function emptyForm() {
  return {
    title: "",
    visibility: "PUBLIC",
    targetMode: "",
    targetIds: [],
    endDate: "",
    endTime: "18:00",
    options: ["", ""],
  };
}

function surveyToForm(survey) {
  const [endDate = "", endTime = "18:00"] = String(survey.endAt || "").split("T");
  const options = (survey.questions?.[0]?.options || []).map((option) => option.label);
  return {
    title: survey.title || "",
    visibility: survey.visibility || "PUBLIC",
    targetMode: survey.targetMode || "",
    targetIds: (survey.targets || []).map((person) => person.id),
    endDate,
    endTime: endTime || "18:00",
    options: options.length >= 2 ? options : ["", ""],
  };
}

function formatWhen(value) {
  if (!value) {
    return "";
  }
  if (value.includes("T") && value.length === 16) {
    const [date, time] = value.split("T");
    return `${date.replaceAll("-", ".")} ${time}`;
  }
  return new Date(value).toLocaleString("ko-KR", {
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function visibilityLabel(value) {
  return value === "PRIVATE" ? "비공개" : "공개";
}

function targetLabel(survey) {
  if (survey.targetMode === "ALL") {
    return "모두";
  }
  return `대상 ${survey.targetTotal}명`;
}

export function SurveyPage() {
  const { surveyId } = useParams();
  const isNew = Boolean(useMatch("/surveys/new"));
  const isEdit = Boolean(useMatch("/surveys/:surveyId/edit"));
  const isForm = isNew || isEdit;
  const { token, isAdmin } = useAuth();
  const { toast } = useAlert();
  const navigate = useNavigate();
  const [surveys, setSurveys] = useState([]);
  const [survey, setSurvey] = useState(null);
  const [people, setPeople] = useState([]);
  const [form, setForm] = useState(emptyForm);
  const [picks, setPicks] = useState({});
  const [picker, setPicker] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  function updateForm(patch) {
    setForm((prev) => ({ ...prev, ...patch }));
  }

  async function loadList(quiet = false) {
    if (!quiet) {
      setLoading(true);
    }
    setError("");
    try {
      const data = await apiRequest("/surveys", { token });
      setSurveys(data.surveys || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function loadSurvey(quiet = false) {
    if (!quiet) {
      setLoading(true);
    }
    setError("");
    try {
      const data = await apiRequest(`/surveys/${surveyId}`, { token });
      const next = data.survey || null;
      setSurvey(next);
      const nextPicks = {};
      (next?.questions || []).forEach((question) => {
        if (question.myOptionId) {
          nextPicks[question.id] = question.myOptionId;
        }
      });
      setPicks(nextPicks);
    } catch (err) {
      setError(err.message);
      setSurvey(null);
    } finally {
      setLoading(false);
    }
  }

  async function loadPeople() {
    try {
      const data = await apiRequest("/events/people", { token });
      setPeople(data.people || []);
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    setSurvey(null);
    setError("");
    if (isNew) {
      setForm(emptyForm());
      setLoading(false);
      loadPeople();
      return;
    }
    if (isEdit) {
      setLoading(true);
      loadPeople();
      apiRequest(`/surveys/${surveyId}`, { token })
        .then((data) => {
          const next = data.survey;
          if (!next?.canEdit) {
            setError("투표가 있거나 종료된 투표는 고칠 수 없습니다.");
            setSurvey(next || null);
            return;
          }
          setSurvey(next);
          setForm(surveyToForm(next));
        })
        .catch((err) => setError(err.message))
        .finally(() => setLoading(false));
      return;
    }
    if (surveyId) {
      loadSurvey();
      return;
    }
    loadList();
  }, [token, surveyId, isNew, isEdit]);

  function updateOption(optionIndex, label) {
    setForm((prev) => ({
      ...prev,
      options: prev.options.map((option, index) => (index === optionIndex ? label : option)),
    }));
  }

  function buildPayload() {
    return {
      title: form.title.trim(),
      description: "",
      visibility: form.visibility,
      targetMode: form.targetMode,
      targetIds: form.targetMode === "SELECTED" ? form.targetIds : [],
      endAt: form.endDate ? `${form.endDate}T${form.endTime || "18:00"}` : "",
      options: form.options.map((option) => option.trim()),
    };
  }

  async function submitForm(event) {
    event.preventDefault();
    if (!form.targetMode) {
      toast("모두 또는 대상자를 선택해 주세요.");
      return;
    }
    if (form.targetMode === "SELECTED" && form.targetIds.length === 0) {
      toast("대상자를 한 명 이상 선택해 주세요.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const data = await apiRequest(isEdit ? `/surveys/${surveyId}` : "/surveys", {
        method: isEdit ? "PATCH" : "POST",
        token,
        body: buildPayload(),
      });
      toast(isEdit ? "투표를 고쳤습니다." : "투표를 만들었습니다.", "success");
      navigate(`/surveys/${data.survey.id}`);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function submitAnswers(event) {
    event.preventDefault();
    const answers = (survey.questions || []).map((question) => ({
      questionId: question.id,
      optionId: picks[question.id],
    }));
    if (answers.some((answer) => !answer.optionId)) {
      toast("항목을 하나 골라 주세요.");
      return;
    }
    setSaving(true);
    try {
      const data = await apiRequest(`/surveys/${survey.id}/response`, {
        method: "PUT",
        token,
        body: { answers },
      });
      setSurvey(data.survey);
      toast("투표했습니다.", "success");
    } catch (err) {
      toast(err.message);
    } finally {
      setSaving(false);
    }
  }

  function toggleTarget(personId) {
    setForm((prev) => {
      const nextIds = new Set(prev.targetIds);
      if (nextIds.has(personId)) {
        nextIds.delete(personId);
      } else {
        nextIds.add(personId);
      }
      return { ...prev, targetMode: "SELECTED", targetIds: [...nextIds] };
    });
  }

  const showBack = Boolean(isForm || surveyId);

  return (
    <PullToRefresh
      className="app-shell calendar-shell game-shell"
      onRefresh={() => {
        if (isForm) {
          return Promise.resolve();
        }
        return surveyId ? loadSurvey(true) : loadList(true);
      }}
      disabled={isForm}
    >
      <header className="app-header">
        {showBack ? (
          <button className="icon-btn" type="button" onClick={() => navigate("/surveys")} aria-label="투표 목록">
            ‹
          </button>
        ) : (
          <span className="icon-btn" aria-hidden="true" />
        )}
        <div className="month-nav">
          <span className="header-title">투표</span>
          <span className="header-title full">투표</span>
        </div>
        <div className="header-actions">
          {!isForm && !surveyId && (
            <button className="today-btn" type="button" onClick={() => navigate("/surveys/new")}>
              만들기
            </button>
          )}
        </div>
      </header>
      <main className="game-page game-hub survey-page">
        {error && <div className="error-banner">{error}</div>}
        {loading ? (
          <p className="empty-state">투표를 불러오는 중...</p>
        ) : isForm && !(isEdit && error) ? (
          <form className="board-composer survey-form" onSubmit={submitForm}>
            <label className="field-label">
              제목
              <input
                value={form.title}
                onChange={(event) => updateForm({ title: event.target.value })}
                placeholder="오늘 점심메뉴선정"
                maxLength={80}
              />
            </label>
            <div className="field-label">
              항목
              {form.options.map((option, optionIndex) => (
                <div key={optionIndex} className="survey-option-row">
                  <span className="survey-option-no">{optionIndex + 1}.</span>
                  <input
                    value={option}
                    onChange={(event) => updateOption(optionIndex, event.target.value)}
                    placeholder={optionIndex === 0 ? "라면" : optionIndex === 1 ? "우동" : "항목"}
                    maxLength={80}
                  />
                  {form.options.length > 2 && (
                    <button
                      type="button"
                      className="ghost-btn chip-btn"
                      onClick={() =>
                        updateForm({
                          options: form.options.filter((_, index) => index !== optionIndex),
                        })
                      }
                    >
                      삭제
                    </button>
                  )}
                </div>
              ))}
              {form.options.length < 8 && (
                <button
                  type="button"
                  className="ghost-btn chip-btn"
                  onClick={() => updateForm({ options: [...form.options, ""] })}
                >
                  항목 추가
                </button>
              )}
            </div>
            <div className="field-label">
              공개
              <div className="survey-choice-row">
                <button
                  type="button"
                  className={`choice-chip${form.visibility === "PUBLIC" ? " active" : ""}`}
                  onClick={() => updateForm({ visibility: "PUBLIC" })}
                >
                  공개
                </button>
                <button
                  type="button"
                  className={`choice-chip${form.visibility === "PRIVATE" ? " active" : ""}`}
                  onClick={() => updateForm({ visibility: "PRIVATE" })}
                >
                  비공개
                </button>
              </div>
              <p className="survey-hint">
                {form.visibility === "PRIVATE"
                  ? "결과는 만든 사람만 볼 수 있습니다."
                  : "투표가 끝나면 대상자도 결과를 볼 수 있습니다."}
              </p>
            </div>
            <div className="field-label">
              대상
              <div className="survey-choice-row">
                <button
                  type="button"
                  className={`choice-chip${form.targetMode === "ALL" ? " active" : ""}`}
                  onClick={() => updateForm({ targetMode: "ALL", targetIds: [] })}
                >
                  모두
                </button>
                <button
                  type="button"
                  className={`choice-chip${form.targetMode === "SELECTED" ? " active" : ""}`}
                  onClick={() => updateForm({ targetMode: "SELECTED" })}
                >
                  대상자 선택
                </button>
              </div>
              <p className="survey-hint">모두는 승인된 가족 전체입니다. 대상자를 고르면 그 사람만 투표를 봅니다.</p>
              {form.targetMode === "SELECTED" && (
                <div className="attendee-list">
                  {people.map((person) => {
                    const checked = form.targetIds.includes(person.id);
                    return (
                      <label key={person.id} className={`attendee-check${checked ? " is-active" : ""}`}>
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleTarget(person.id)}
                        />
                        {person.name}
                      </label>
                    );
                  })}
                </div>
              )}
            </div>
            <div className="field-label">
              종료 시간
              <div className="picker-field-row">
                <button type="button" className="picker-field" onClick={() => setPicker("date")}>
                  {form.endDate ? formatShortDate(form.endDate) : "날짜 없음"}
                </button>
                <button
                  type="button"
                  className="picker-field"
                  disabled={!form.endDate}
                  onClick={() => setPicker("time")}
                >
                  {form.endDate ? form.endTime : "시간"}
                </button>
                {form.endDate && (
                  <button
                    type="button"
                    className="ghost-btn chip-btn"
                    onClick={() => updateForm({ endDate: "", endTime: "18:00" })}
                  >
                    지우기
                  </button>
                )}
              </div>
              <p className="survey-hint">시간을 비우면 만든 사람이 직접 종료할 때까지 열려 있습니다.</p>
            </div>
            <div className="modal-actions">
              <button className="ghost-btn" type="button" onClick={() => navigate("/surveys")} disabled={saving}>
                취소
              </button>
              <button className="primary-btn" type="submit" disabled={saving}>
                {saving ? "저장 중..." : isEdit ? "저장" : "만들기"}
              </button>
            </div>
            {picker === "date" && (
              <DatePickerSheet
                value={form.endDate}
                onClose={() => setPicker(null)}
                onSelect={(value) => {
                  updateForm({ endDate: value, endTime: form.endTime || "18:00" });
                  setPicker(null);
                }}
              />
            )}
            {picker === "time" && (
              <TimePickerSheet
                value={form.endTime}
                onClose={() => setPicker(null)}
                onSelect={(value) => {
                  updateForm({ endTime: value });
                  setPicker(null);
                }}
              />
            )}
          </form>
        ) : surveyId && survey ? (
          <article className="board-post survey-detail">
            <div className="survey-meta">
              <span className={`survey-badge${survey.status === "CLOSED" ? " is-closed" : ""}`}>
                {survey.status === "CLOSED" ? "종료" : "진행 중"}
              </span>
              <span className="survey-badge">{visibilityLabel(survey.visibility)}</span>
              <span className="survey-badge">{targetLabel(survey)}</span>
            </div>
            <h2 className="board-detail-title">{survey.title}</h2>
            <div className="board-detail-meta">
              <span>{survey.authorName}</span>
              <span>{formatWhen(survey.createdAt)}</span>
              <span>
                투표 {survey.responseCount}/{survey.targetTotal}
              </span>
            </div>
            {survey.endAt && <p className="survey-hint">종료 예정 {formatWhen(survey.endAt)}</p>}
            {survey.description && <p className="board-post-body">{survey.description}</p>}
            {survey.canManage && survey.targets?.length > 0 && (
              <p className="survey-hint">대상: {survey.targets.map((person) => person.name).join(", ")}</p>
            )}
            {survey.canEdit && (
              <div className="board-actions">
                <button className="ghost-btn chip-btn" type="button" onClick={() => navigate(`/surveys/${survey.id}/edit`)}>
                  수정
                </button>
              </div>
            )}
            {survey.canAnswer ? (
              <form className="survey-questions" onSubmit={submitAnswers}>
                {(survey.questions || []).slice(0, 1).map((question) => (
                  <fieldset key={question.id} className="survey-question">
                    <legend className="sr-only">{survey.title}</legend>
                    {question.options.map((option, optionIndex) => (
                      <label
                        key={option.id}
                        className={`survey-radio${picks[question.id] === option.id ? " is-selected" : ""}`}
                      >
                        <span className="survey-option-no">{optionIndex + 1}.</span>
                        <span className="survey-option-label">{option.label}</span>
                        <input
                          type="radio"
                          name={`question-${question.id}`}
                          checked={picks[question.id] === option.id}
                          onChange={() => setPicks((prev) => ({ ...prev, [question.id]: option.id }))}
                        />
                      </label>
                    ))}
                  </fieldset>
                ))}
                <button className="primary-btn" type="submit" disabled={saving}>
                  {saving ? "저장 중..." : "투표하기"}
                </button>
              </form>
            ) : (
              <div className="survey-questions">
                {survey.status === "OPEN" && survey.answered && (
                  <p className="survey-hint">이미 투표해서 바꿀 수 없습니다.</p>
                )}
                {survey.status === "OPEN" && !survey.isTarget && (
                  <p className="survey-hint">대상자가 아니라 투표할 수 없습니다.</p>
                )}
                {survey.status === "CLOSED" && !survey.canSeeResults && (
                  <p className="survey-hint">비공개 투표입니다. 결과는 만든 사람만 볼 수 있습니다.</p>
                )}
                {(survey.questions || []).slice(0, 1).map((question) => (
                  <section key={question.id} className="survey-question">
                    {question.options.map((option, optionIndex) => {
                      const mine = question.myOptionId === option.id;
                      const percent =
                        survey.canSeeResults && survey.responseCount > 0
                          ? Math.round((option.count / survey.responseCount) * 100)
                          : 0;
                      return (
                        <div key={option.id} className={`survey-result${mine ? " is-mine" : ""}`}>
                          <div className="survey-result-label">
                            <span>
                              {optionIndex + 1}. {option.label}
                              {mine ? " · 내 표" : ""}
                            </span>
                            {survey.canSeeResults && (
                              <span>
                                {option.count}명 ({percent}%)
                              </span>
                            )}
                          </div>
                          {survey.canSeeResults && (
                            <>
                              <div className="survey-bar-track">
                                <span className="survey-bar-fill" style={{ width: `${percent}%` }} />
                              </div>
                              {option.voters?.length > 0 && (
                                <p className="survey-voters">{option.voters.map((voter) => voter.name).join(", ")}</p>
                              )}
                            </>
                          )}
                        </div>
                      );
                    })}
                  </section>
                ))}
              </div>
            )}
          </article>
        ) : surveyId ? (
          !error && <p className="empty-state">투표를 찾을 수 없습니다.</p>
        ) : (
          <div className="survey-list">
            {surveys.length === 0 ? (
              <p className="empty-state">나한테 해당하는 투표가 없습니다.</p>
            ) : (
              surveys.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className="survey-card"
                  onClick={() => navigate(`/surveys/${item.id}`)}
                >
                  <div className="survey-meta">
                    <span className={`survey-badge${item.status === "CLOSED" ? " is-closed" : ""}`}>
                      {item.status === "CLOSED" ? "종료" : "진행 중"}
                    </span>
                    <span className="survey-badge">{visibilityLabel(item.visibility)}</span>
                    <span className="survey-badge">{targetLabel(item)}</span>
                    {item.answered && <span className="survey-badge">투표함</span>}
                  </div>
                  <strong className="survey-card-title">{item.title}</strong>
                  <span className="survey-card-sub">
                    {item.authorName}
                    {item.endAt ? ` · ${formatWhen(item.endAt)} 종료` : ""}
                    {` · 투표 ${item.responseCount}/${item.targetTotal}`}
                  </span>
                </button>
              ))
            )}
          </div>
        )}
      </main>
      <BottomNav isAdmin={isAdmin} onAdd={() => navigate("/calendar")} />
    </PullToRefresh>
  );
}
