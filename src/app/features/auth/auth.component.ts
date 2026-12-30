import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';

type AuthMode = 'login' | 'register';

@Component({
  selector: 'app-auth',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterLink],
  templateUrl: './auth.component.html',
})
export class AuthComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  mode: AuthMode = 'login';
  isSubmitting = false;
  errorMessage: string | null = null;
  statusMessage: string | null = null;

  readonly authForm = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(6)]],
  });

  ngOnInit(): void {
    const routeMode = this.route.snapshot.data?.['mode'] as AuthMode | undefined;
    if (routeMode === 'register' || routeMode === 'login') {
      this.mode = routeMode;
    }
  }

  switchMode(targetMode: AuthMode): void {
    this.mode = targetMode;
    this.errorMessage = null;
    this.statusMessage = null;
    this.router.navigate([targetMode === 'login' ? '/login' : '/register']);
  }

  onSubmit(): void {
    this.errorMessage = null;
    this.statusMessage = null;

    if (this.authForm.invalid) {
      this.authForm.markAllAsTouched();
      this.errorMessage = 'Revisa el correo electrónico y la contraseña (mínimo 6 caracteres).';
      return;
    }

    const credentials = this.authForm.getRawValue();
    this.isSubmitting = true;

    if (this.mode === 'register') {
      this.authService.register(credentials).subscribe({
        next: (res) => {
          this.isSubmitting = false;
          this.statusMessage =
            res?.message || 'Cuenta creada correctamente. Ya puedes iniciar sesión.';
          this.mode = 'login';
          this.authForm.patchValue({ password: '' });
        },
        error: (err) => {
          this.isSubmitting = false;
          this.errorMessage =
            err?.error?.message || 'No se pudo completar el registro. Inténtalo de nuevo.';
        },
      });
      return;
    }

    this.authService.login(credentials).subscribe({
      next: () => {
        this.isSubmitting = false;
        const role = this.authService.getCurrentRole();
        const destination = role === 'ADMIN' ? ['/admin'] : ['/app/calendar'];
        this.router.navigate(destination);
      },
      error: (err) => {
        this.isSubmitting = false;
        this.errorMessage =
          err?.error?.message || 'Credenciales no válidas. Comprueba tu correo y contraseña.';
      },
    });
  }

  get emailControl() {
    return this.authForm.controls.email;
  }

  get passwordControl() {
    return this.authForm.controls.password;
  }
}