import type { AppConfig } from '../config';
import type { FileStorage } from './file-storage';
import { LocalStorage } from './local';
import { S3Storage } from './s3';

export type { FileStorage } from './file-storage';

export function createStorage(config: AppConfig): FileStorage {
  if (config.STORAGE_DRIVER === 's3')
    return new S3Storage({
      endpoint: config.S3_ENDPOINT as string,
      region: config.S3_REGION as string,
      bucket: config.S3_BUCKET as string,
      accessKeyId: config.S3_ACCESS_KEY_ID as string,
      secretAccessKey: config.S3_SECRET_ACCESS_KEY as string,
    });
  return new LocalStorage(config.STORAGE_LOCAL_DIR);
}
