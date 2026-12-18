package main

import (
	"bufio"
	webview "github.com/jchv/go-webview2"
	"github.com/jchv/go-webview2/webviewloader"
	"golang.org/x/sys/windows"
	"html"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strings"
	"syscall"
	"unsafe"
)

const origin = "http://127.0.0.1:17861"

func alert(msg string) {
	text, _ := windows.UTF16PtrFromString(msg)
	title, _ := windows.UTF16PtrFromString("AutoMate")
	windows.MessageBox(0, text, title, windows.MB_ICONERROR)
}
func screen(msg string) string {
	return `<!doctype html><meta charset="utf-8"><style>body{display:grid;place-content:center;height:90vh;background:#f5f5f7;font:17px Segoe UI;color:#1c1c1e;text-align:center}h1{color:#e33135}p{max-width:480px;line-height:1.55}</style><h1>AutoMate</h1><p>` + html.EscapeString(msg) + "</p>"
}
func main() {
	runtime.LockOSThread()
	if version, e := webviewloader.GetInstalledVersion(); e != nil || version == "" {
		alert("Установите Microsoft Edge WebView2 Runtime с сайта Microsoft и повторите запуск.")
		return
	}
	exe, e := os.Executable()
	if e != nil {
		return
	}
	dir := filepath.Join(filepath.Dir(exe), "runtime")
	profile, e := os.UserCacheDir()
	if e != nil {
		alert("Профиль Windows недоступен")
		return
	}
	w := webview.NewWithOptions(webview.WebViewOptions{DataPath: filepath.Join(profile, "AutoTracker", "Profile"), AutoFocus: true, WindowOptions: webview.WindowOptions{Title: "AutoMate", Center: true, Width: 1120, Height: 790, IconId: 1}})
	if w == nil {
		alert("Не удалось открыть окно WebView2")
		return
	}
	defer w.Destroy()
	args := []string{"desktop.mjs"}
	msg := "Открываем журнал автомобиля…"
	if strings.Contains(strings.ToLower(filepath.Base(exe)), "qwen") {
		args = append(args, "--qwen")
		msg = "Подготовка Qwen. При первом запуске загрузится 1,55 ГБ. Это может занять несколько минут."
	}
	w.SetHtml(screen(msg))
	// Stop the server and model even if the desktop process unexpectedly exits.
	job, e := windows.CreateJobObject(nil, nil)
	if e != nil {
		alert(e.Error())
		return
	}
	defer windows.CloseHandle(job)
	var limits windows.JOBOBJECT_EXTENDED_LIMIT_INFORMATION
	limits.BasicLimitInformation.LimitFlags = windows.JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE
	if _, e = windows.SetInformationJobObject(job, windows.JobObjectExtendedLimitInformation, uintptr(unsafe.Pointer(&limits)), uint32(unsafe.Sizeof(limits))); e != nil {
		alert(e.Error())
		return
	}
	cmd := exec.Command(filepath.Join(dir, "node.exe"), args...)
	cmd.Dir = dir
	cmd.SysProcAttr = &syscall.SysProcAttr{HideWindow: true, CreationFlags: windows.CREATE_NO_WINDOW}
	output, e := cmd.StdoutPipe()
	if e != nil {
		alert(e.Error())
		return
	}
	if e = cmd.Start(); e != nil {
		alert("Распакуйте архив целиком. " + e.Error())
		return
	}
	proc, e := windows.OpenProcess(windows.PROCESS_SET_QUOTA|windows.PROCESS_TERMINATE, false, uint32(cmd.Process.Pid))
	if e == nil {
		e = windows.AssignProcessToJobObject(job, proc)
		windows.CloseHandle(proc)
	}
	if e != nil {
		cmd.Process.Kill()
		alert(e.Error())
		return
	}
	go func() {
		scanner := bufio.NewScanner(output)
		for scanner.Scan() {
			if scanner.Text() == "AUTO_TRACKER_READY" {
				w.Dispatch(func() { w.Navigate(origin) })
			}
		}
		cmd.Wait()
		w.Dispatch(func() {
			w.SetHtml(screen("Служба остановлена. Закройте предыдущую версию AutoMate и повторите запуск. Если не загрузилась модель, запустите AutoMate.exe без Qwen."))
		})
	}()
	w.Run()
}
