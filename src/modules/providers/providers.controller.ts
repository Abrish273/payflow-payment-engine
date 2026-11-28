import { Request, Response } from "express";
import { asyncHandler } from "../../common/utils/async-handler";
import { AppError } from "../../common/errors/app-error";
import { providersService } from "./providers.service";
import { listProvidersQuerySchema } from "./providers.validation";

export const listProviders = asyncHandler(
  async (req: Request, res: Response) => {
    const { error, value } = listProvidersQuerySchema.validate(req.query, {
      abortEarly: false,
      stripUnknown: true,
      convert: true,
    });

    if (error) {
      throw new AppError(
        error.details.map((detail) => detail.message).join("; "),
        400,
        "VALIDATION_ERROR",
      );
    }

    res.status(200).json({
      success: true,
      data: providersService.getProviderInfo(value),
    });
  },
);
