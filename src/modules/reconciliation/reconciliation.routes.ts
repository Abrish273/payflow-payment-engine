import { Router } from "express";
import { adminAuth } from "../../common/middleware/admin-auth.middleware";
import { reconciliationController } from "./reconciliation.controller";

const router = Router();

router.use(adminAuth);

router.get("/", reconciliationController.listCases);
router.get("/summary", reconciliationController.summary);
router.get("/:id", reconciliationController.getCaseById);
router.post("/:id/run", reconciliationController.runInquiry);
router.post("/:id/review", reconciliationController.manualReview);

export default router;
