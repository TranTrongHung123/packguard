export const accountDomain = "accounts.packguard.invalid";
export function loginEmail(value: string) {
  const login = value.trim().toLowerCase();
  return login.includes("@") ? login : `${login}@${accountDomain}`;
}
export function validUsername(value: unknown): value is string {
  return typeof value === "string" && /^[a-z0-9][a-z0-9_.-]{3,39}$/.test(value);
}
export function validPassword(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length > 0 &&
    new TextEncoder().encode(value).length <= 72
  );
}
export type AccountAction =
  | {
      action: "register";
      username: string;
      password: string;
      shopName: string;
      employeeCode: string;
    }
  | {
      action: "create_employee";
      username: string;
      password: string;
      employeeCode: string;
    }
  | {
      action: "reset_employee";
      employeeId: string;
      password: string;
      currentPassword: string;
    }
  | { action: "change_password"; password: string; currentPassword: string };
export function parseAccountAction(body: unknown): AccountAction {
  if (!body || typeof body !== "object" || Array.isArray(body))
    throw new Error("Yêu cầu không hợp lệ.");
  const data = body as Record<string, unknown>;
  const username =
    typeof data.username === "string" ? data.username.trim().toLowerCase() : "";
  const employeeCode =
    typeof data.employeeCode === "string" ? data.employeeCode.trim() : "";
  if (!validPassword(data.password))
    throw new Error("Vui lòng nhập mật khẩu (tối đa 72 byte).");
  if (data.action === "register" || data.action === "create_employee") {
    if (!validUsername(username))
      throw new Error(
        "Tên đăng nhập gồm 4–40 ký tự: chữ thường, số, dấu chấm, gạch ngang hoặc gạch dưới.",
      );
    if (!/^[A-Za-z0-9_-]{1,40}$/.test(employeeCode))
      throw new Error(
        "Mã nhân viên gồm 1–40 chữ, số, gạch ngang hoặc gạch dưới.",
      );
    if (data.action === "create_employee")
      return {
        action: data.action,
        username,
        password: data.password,
        employeeCode,
      };
    const shopName =
      typeof data.shopName === "string" ? data.shopName.trim() : "";
    if (!shopName || shopName.length > 120)
      throw new Error("Tên shop cần 1–120 ký tự.");
    return {
      action: data.action,
      username,
      password: data.password,
      employeeCode,
      shopName,
    };
  }
  if (
    typeof data.currentPassword !== "string" ||
    !data.currentPassword ||
    new TextEncoder().encode(data.currentPassword).length > 256
  )
    throw new Error("Nhập mật khẩu hiện tại để xác nhận.");
  if (data.action === "change_password") {
    if (data.password === data.currentPassword)
      throw new Error("Mật khẩu mới phải khác mật khẩu hiện tại.");
    return {
      action: data.action,
      password: data.password,
      currentPassword: data.currentPassword,
    };
  }
  if (
    data.action === "reset_employee" &&
    typeof data.employeeId === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      data.employeeId,
    )
  ) {
    return {
      action: data.action,
      employeeId: data.employeeId,
      password: data.password,
      currentPassword: data.currentPassword,
    };
  }
  throw new Error("Thao tác không được hỗ trợ.");
}
