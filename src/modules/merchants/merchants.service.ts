
import { merchantsRepository } from "./merchants.repository";
import { AppError } from "../../common/errors/app-error";

export const merchantsService = {
  async createMerchant(data: {
    name: string;
    email: string;
  }) {
    const existing = await merchantsRepository.findByEmail(
      data.email,
    );

    if (existing) {
      throw new AppError(
        "Merchant email already exists",
        409,
        "MERCHANT_ALREADY_EXISTS",
      );
    }

    return merchantsRepository.create(data);
  },

  async getMerchant(id: string) {
    const merchant = await merchantsRepository.findById(id);

    if (!merchant) {
      throw new AppError(
        "Merchant not found",
        404,
        "MERCHANT_NOT_FOUND",
      );
    }

    return merchant;
  },
};
