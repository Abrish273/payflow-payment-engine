import { Router } from "express";

import { asyncHandler } from "../../common/utils/async-handler";
import {
  getHealth,
  getLiveness,
  getReadiness,
} from "./health.controller";

export const healthRouter = Router();

healthRouter.get("/", asyncHandler(getHealth));
healthRouter.get("/live", asyncHandler(getLiveness));
healthRouter.get("/ready", asyncHandler(getReadiness));