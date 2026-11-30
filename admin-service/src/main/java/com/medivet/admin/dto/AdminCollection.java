package com.medivet.admin.dto;

import java.util.List;

public record AdminCollection<T>(List<T> items, boolean available) {
}
