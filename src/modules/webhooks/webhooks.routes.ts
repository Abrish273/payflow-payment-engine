import { Router } from "express";
import { apiKeyAuth } from "../api-keys/api-key-auth.middleware";
import { webhookEndpointsController } from "./endpoints/endpoints.controller";
import { webhookDeliveryController } from "./delivery/delivery.controller";

const router = Router();

router.use(apiKeyAuth);

router.post("/endpoints", webhookEndpointsController.create);
router.get("/endpoints", webhookEndpointsController.list);
router.patch("/endpoints/:id", webhookEndpointsController.update);
router.delete("/endpoints/:id", webhookEndpointsController.remove);

router.get("/deliveries", webhookDeliveryController.list);
router.get("/deliveries/:id", webhookDeliveryController.getById);
router.post("/deliveries/:id/replay", webhookDeliveryController.replay);

export default router;
