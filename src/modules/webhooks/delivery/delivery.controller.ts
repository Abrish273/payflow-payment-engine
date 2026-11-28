import { Request, Response } from "express";
import { asyncHandler } from "../../../common/utils/async-handler";
import { webhookDeliveryService } from "./delivery.service";

function getParam(value: string | string[]): string {
  return Array.isArray(value) ? value[0] : value;
}

export const webhookDeliveryController = {
  list: asyncHandler(async (req: Request, res: Response) => {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));

    const result = await webhookDeliveryService.list(
      req.merchant!.id,
      page,
      limit,
    );

    res.status(200).json({
      success: true,
      ...result,
    });
  }),

  getById: asyncHandler(async (req: Request, res: Response) => {
    const delivery = await webhookDeliveryService.getById(
      req.merchant!.id,
      getParam(req.params.id),
    );

    res.status(200).json({
      success: true,
      data: delivery,
    });
  }),

  replay: asyncHandler(async (req: Request, res: Response) => {
    const delivery = await webhookDeliveryService.replay(
      req.merchant!.id,
      getParam(req.params.id),
    );

    res.status(202).json({
      success: true,
      message: "Webhook delivery queued for replay",
      data: delivery,
    });
  }),
};
