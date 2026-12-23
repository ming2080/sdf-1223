import React, { useState } from 'react';
import { CockpitUserInfo } from '../dashboard/CockpitDashboard';
import { ShieldCheck, User, Lock, ArrowRight, CheckCircle2, CloudSun } from 'lucide-react';

interface LoginViewProps {
  loggedOutMessage?: string;
  onLoginSuccess: (user: CockpitUserInfo) => void;
}

const PRESET_ACCOUNTS: Array<CockpitUserInfo & { username: string }> = [
  {
    username: 'zhanggong',
    name: '张工',
    role: '驻场畜牧主管',
    avatarText: '张',
    account: 'zhanggong@tingchun.cn',
    department: '南平庭春鹿业示范基地',
  },
  {
    username: 'admin',
    name: '林主任',
    role: '基地运营总监',
    avatarText: '林',
    account: 'linzhuren@tingchun.cn',
    department: '南平庭春鹿业总控中心',
  },
];

export const LoginView: React.FC<LoginViewProps> = ({ loggedOutMessage, onLoginSuccess }) => {
  const [username, setUsername] = useState('zhanggong');
  const [password, setPassword] = useState('••••••••');
  const [errorMsg, setErrorMsg] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = username.trim();
    if (!trimmed) {
      setErrorMsg('请输入登录账号');
      return;
    }
    const matched = PRESET_ACCOUNTS.find(
      (a) => a.username === trimmed.toLowerCase() || a.name === trimmed || a.account === trimmed
    );
    if (matched) {
      onLoginSuccess({
        name: matched.name,
        role: matched.role,
        avatarText: matched.avatarText,
        account: matched.account,
        department: matched.department,
      });
    } else {
      onLoginSuccess({
        name: trimmed,
        role: '基地值守专员',
        avatarText: trimmed.slice(0, 1).toUpperCase(),
        account: `${trimmed}@tingchun.cn`,
        department: '南平庭春鹿业示范基地',
      });
    }
  };

  return (
    <div
      className="relative min-h-screen w-screen overflow-hidden flex items-center justify-center p-4 select-none font-sans"
      style={{
        background:
          'linear-gradient(168deg, #1b6dc4 0%, #58ace6 36%, #cbe6f6 68%, #9cc29d 85%, #4a7846 100%)',
      }}
    >
      {/* 柔和云雾光晕装饰 */}
      <div
        className="pointer-events-none absolute -top-24 left-1/4 w-[520px] h-[260px] rounded-full opacity-55 blur-3xl"
        style={{ background: 'radial-gradient(circle, #ffffff 0%, transparent 72%)' }}
      />
      <div
        className="pointer-events-none absolute top-16 right-1/6 w-[420px] h-[220px] rounded-full opacity-45 blur-3xl"
        style={{ background: 'radial-gradient(circle, #f0f9ff 0%, transparent 70%)' }}
      />

      <div className="relative z-10 w-full max-w-md rounded-3xl cockpit-glass p-7 sm:p-8 text-white shadow-[0_24px_60px_rgba(8,26,44,0.38)]">
        {/* 顶部标志与标题 */}
        <div className="flex flex-col items-center text-center mb-6">
          <div className="w-13 h-13 rounded-2xl bg-gradient-to-br from-emerald-400 via-teal-500 to-sky-500 flex items-center justify-center shadow-[0_10px_26px_rgba(16,185,129,0.35)] mb-3.5">
            <ShieldCheck className="w-7 h-7 text-white" />
          </div>
          <h1 className="text-xl font-extrabold tracking-[0.14em] text-white">
            南平庭春鹿业驾驶舱
          </h1>
          <p className="text-xs text-sky-100/80 mt-1 flex items-center gap-1.5">
            <CloudSun className="w-3.5 h-3.5 text-amber-300" />
            <span>生态养殖三维数字孪生与物联管控平台</span>
          </p>
        </div>

        {/* 注销反馈提示 */}
        {loggedOutMessage && (
          <div className="mb-5 px-3.5 py-2.5 rounded-xl bg-emerald-400/18 border border-emerald-300/35 text-xs text-emerald-100 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0" />
            <span>{loggedOutMessage}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-sky-100/90 block">操作员账号</label>
            <div className="relative">
              <User className="w-4 h-4 text-sky-200/70 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={username}
                onChange={(e) => {
                  setUsername(e.target.value);
                  setErrorMsg('');
                }}
                placeholder="请输入账号或姓名"
                className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/14 focus:bg-white/16 border border-white/20 focus:border-sky-300 text-sm text-white placeholder:text-sky-100/50 focus:outline-none transition-colors"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-sky-100/90 block">登录密码</label>
            <div className="relative">
              <Lock className="w-4 h-4 text-sky-200/70 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="请输入登录密码"
                className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/14 focus:bg-white/16 border border-white/20 focus:border-sky-300 text-sm text-white placeholder:text-sky-100/50 focus:outline-none transition-colors"
              />
            </div>
          </div>

          {errorMsg && <div className="text-xs text-rose-300">{errorMsg}</div>}

          <button
            type="submit"
            className="w-full py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-sky-500 hover:from-emerald-400 hover:to-sky-400 text-white font-bold text-sm flex items-center justify-center gap-2 shadow-[0_10px_24px_rgba(14,165,233,0.32)] transition-all cursor-pointer mt-2"
          >
            <span>登录进入驾驶舱</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>

        {/* 快速切换演示身份 */}
        <div className="mt-5 pt-4 border-t border-white/12">
          <div className="text-[11px] text-sky-100/70 mb-2">快捷值班账号：</div>
          <div className="grid grid-cols-2 gap-2">
            {PRESET_ACCOUNTS.map((acc) => (
              <button
                key={acc.username}
                type="button"
                onClick={() => onLoginSuccess(acc)}
                className="px-3 py-2 rounded-xl bg-white/8 hover:bg-white/15 border border-white/14 flex items-center gap-2 text-left transition-colors cursor-pointer"
              >
                <span className="w-7 h-7 rounded-full bg-emerald-500/80 text-white font-bold text-xs flex items-center justify-center shrink-0">
                  {acc.avatarText}
                </span>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-white truncate">{acc.name}</div>
                  <div className="text-[10px] text-sky-100/75 truncate">{acc.role}</div>
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
