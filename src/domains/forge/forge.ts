import type { I10 } from '../../i10';
import type {
  EnableForgeOptions,
  EnableForgeRequestOptions,
  EnableForgeResponse,
  EnableForgeResponseSuccess,
} from './interfaces/enable-forge.interface';

export class Forge {
  constructor(private readonly resend: I10) {}

  async enable(
    payload: EnableForgeOptions,
    requestOptions: EnableForgeRequestOptions = {},
  ): Promise<EnableForgeResponse> {
    const data = await this.resend.post<EnableForgeResponseSuccess>(
      `/domains/${payload.id}/forge`,
      {
        custom_return_path: payload.customReturnPath,
      },
      requestOptions,
    );
    return data;
  }
}
