import type { RequestOptions } from '../common/interfaces/request-options.interface';
import type { I10 } from '../i10';
import type { GetUsageResponse, GetUsageResponseSuccess } from './interfaces';

export class Usage {
  constructor(private readonly resend: I10) {}

  async get(requestOptions: RequestOptions = {}): Promise<GetUsageResponse> {
    const data = await this.resend.get<GetUsageResponseSuccess>(
      '/usage',
      requestOptions,
    );
    return data;
  }
}
