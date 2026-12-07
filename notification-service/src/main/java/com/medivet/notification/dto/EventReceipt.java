package com.medivet.notification.dto;

public record EventReceipt(String eventId, String status, int attempts, boolean duplicate) {
}
