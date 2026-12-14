import { CreateBucketCommand, GetObjectCommand, HeadBucketCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { getServerEnv } from "@/lib/env";

let client: S3Client | undefined;
let bucketPromise: Promise<void> | undefined;

function getClient() {
  const env = getServerEnv();
  client ??= new S3Client({
    endpoint: env.S3_ENDPOINT,
    region: env.S3_REGION,
    forcePathStyle: env.S3_FORCE_PATH_STYLE,
    credentials: { accessKeyId: env.S3_ACCESS_KEY, secretAccessKey: env.S3_SECRET_KEY },
  });
  return client;
}

async function ensureBucket() {
  const env = getServerEnv();
  try {
    await getClient().send(new HeadBucketCommand({ Bucket: env.S3_BUCKET }));
  } catch (error) {
    if (env.NODE_ENV === "production") throw error;
    await getClient().send(new CreateBucketCommand({ Bucket: env.S3_BUCKET }));
  }
}

export async function storeAttachment(input: { key: string; body: Buffer; contentType: string }) {
  const env = getServerEnv();
  bucketPromise ??= ensureBucket();
  await bucketPromise;
  await getClient().send(new PutObjectCommand({
    Bucket: env.S3_BUCKET,
    Key: input.key,
    Body: input.body,
    ContentType: input.contentType,
    ServerSideEncryption: env.NODE_ENV === "production" ? "AES256" : undefined,
    Metadata: { scanned: "true" },
  }));
}

export async function getAttachmentDownloadUrl(key: string, downloadName: string) {
  const env = getServerEnv();
  return getSignedUrl(
    getClient(),
    new GetObjectCommand({
      Bucket: env.S3_BUCKET,
      Key: key,
      ResponseContentDisposition: `attachment; filename*=UTF-8''${encodeURIComponent(downloadName)}`,
    }),
    { expiresIn: 60 },
  );
}

export async function readStorageObject(key: string) {
  const result = await getClient().send(new GetObjectCommand({ Bucket: getServerEnv().S3_BUCKET, Key: key }));
  if (!result.Body) throw new Error("Imagem indisponível.");
  return { body: await result.Body.transformToByteArray(), contentType: result.ContentType ?? "application/octet-stream" };
}
