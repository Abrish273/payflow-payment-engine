
import { Router } from "express";
import { apiKeyAuth } from "../api-keys/api-key-auth.middleware";
import * as paymentsController from "./payments.controller";

const router = Router();

router.use(apiKeyAuth);

router.post("/", paymentsController.createPayment);
router.get("/", paymentsController.listPayments);
router.get("/reference/:reference", paymentsController.getPaymentByReference);
router.get("/:paymentId", paymentsController.getPayment);

export default router;