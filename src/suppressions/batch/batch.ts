import type { RequestOptions } from '../../common/interfaces/request-options.interface';
import type { I10 } from '../../i10';
import type {
  BatchAddSuppressionsOptions,
  BatchAddSuppressionsResponse,
  BatchAddSuppressionsResponseSuccess,
  BatchRemoveSuppressionsOptions,
  BatchRemoveSuppressionsResponse,
  BatchRemoveSuppressionsResponseSuccess,
} from './interfaces';

export class Batch {
  constructor(private readonly resend: I10) {}

  async add(
    options: BatchAddSuppressionsOptions,
    requestOptions: RequestOptions = {},
  ): Promise<BatchAddSuppressionsResponse> {
    return this.resend.post<BatchAddSuppressionsResponseSuccess>(
      '/suppressions/batch/add',
      options,
      requestOptions,
    );
  }

  async remove(
    options: BatchRemoveSuppressionsOptions,
    requestOptions: RequestOptions = {},
  ): Promise<BatchRemoveSuppressionsResponse> {
    return this.resend.post<BatchRemoveSuppressionsResponseSuccess>(
      '/suppressions/batch/remove',
      options,
      requestOptions,
    );
  }
}
