import path from "node:path";

/** 数据目录：默认项目根目录下的 data/，可用 LM_DATA_DIR 覆盖（便于测试与自定义部署）。 */
export function dataDir(): string {
  const custom = process.env.LM_DATA_DIR?.trim();
  return custom ? path.resolve(custom) : path.join(process.cwd(), "data");
}

export function uploadsDir(): string {
  return path.join(dataDir(), "uploads");
}

export function databasePath(): string {
  return path.join(dataDir(), "lostmedia.sqlite");
}
