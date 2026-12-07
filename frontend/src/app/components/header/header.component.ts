import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { formatRoleLabel } from '../../utils/display-labels';

@Component({
  selector: 'app-header',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './header.component.html',
  styleUrls: ['./header.component.scss']
})
export class HeaderComponent {
  searchQuery = '';
  notificationCount = 3;
  user = { name: 'Mayssa BEN AMOR', role: 'UTILISATEUR' };
  readonly roleLabel = formatRoleLabel;
}
