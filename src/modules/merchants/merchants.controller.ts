
import { Request, Response } from "express";
import { merchantsService } from "./merchants.service";
import { asyncHandler } from "../../common/utils/async-handler";

export const getCurrentMerchant = asyncHandler(
  async (req: Request, res: Response) => {
    res.status(200).json({
      success: true,
      data: {
        merchant: req.merchant,
      },
    });
  },
);

export const getMerchantProfile = asyncHandler(
  async (req: Request, res: Response) => {
    const merchant = await merchantsService.getMerchant(
      req.merchant!.id,
    );

    res.status(200).json({
      success: true,
      data: {
        merchant: {
          id: merchant.id,
          name: merchant.name,
          email: merchant.email,
          status: merchant.status,
          createdAt: merchant.createdAt,
        },
      },
    });
  },
);
