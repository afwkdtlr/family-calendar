import { Router } from "express";
import {
  closeSurvey,
  createSurvey,
  deleteSurvey,
  getSurvey,
  listSurveys,
  respondSurvey,
  updateSurvey,
} from "../controllers/surveyController.js";
import { authenticate, requireApproved } from "../middleware/auth.js";

export const surveyRouter = Router();

surveyRouter.use(authenticate, requireApproved);
surveyRouter.get("/", listSurveys);
surveyRouter.post("/", createSurvey);
surveyRouter.get("/:surveyId", getSurvey);
surveyRouter.patch("/:surveyId", updateSurvey);
surveyRouter.delete("/:surveyId", deleteSurvey);
surveyRouter.post("/:surveyId/close", closeSurvey);
surveyRouter.put("/:surveyId/response", respondSurvey);
