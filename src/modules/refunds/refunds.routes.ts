import { Router } from "express";
import { apiKeyAuth } from "../api-keys/api-key-auth.middleware";
import * as refundsController from "./refunds.controller";

const router = Router();

router.use(apiKeyAuth);

router.post(
  "/payments/:paymentId/refunds",
  refundsController.createRefund
);

router.get(
  "/refunds",
  refundsController.listRefunds
);

router.get(
  "/refunds/reference/:reference",
  refundsController.getRefundByReference
);

router.get(
  "/refunds/:refundId",
  refundsController.getRefund
);

export default router;
