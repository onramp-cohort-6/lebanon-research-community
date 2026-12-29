declare namespace NodeJS {
  interface ProcessEnv {
    DATABASE_URL: string;
    REDIS_URL: string;
    APP_URL: string;
    API_URL?: string;
    EMAIL_LINK_SECRET?: string;
    SMTP_URL?: string;
    MAIL_FROM?: string;
    S3_BUCKET: string;
    S3_ACCESS_KEY_ID: string;
    S3_SECRET_ACCESS_KEY: string;
    S3_REGION?: string;
    S3_ENDPOINT?: string;
    S3_PUBLIC_ENDPOINT?: string;
    S3_FORCE_PATH_STYLE?: 'true' | 'false';
    GEMINI_API_KEY?: string;
    MEILI_URL?: string;
    MEILI_API_KEY?: string;
    TRUST_PROXY_HOPS?: string;
  }
}
